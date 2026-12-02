import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDomain } from "tldts";
import { z } from "zod";
import type { Ajan } from "../ajan.js";
import { ajanOlaySuzgeci, okunurYollar } from "../ajan-izinleri.js";
import { KILIT_ILETISI, type Butunluk } from "../butunluk.js";
import { AjanCiktiHatasi, Bulunamadi, Cakisma, GecersizGirdi, KapiIhlali, Kilitli, Reddedildi } from "../hatalar.js";
import { NUMARASIZ_OLAY, type OlayYayini, type Sira } from "../sira.js";
import { OlaySemasi, type Olay } from "../tipler.js";
import { adGecerli, gercekYol } from "../yollar.js";
import {
  animasyonAraci, aracCiktisi, bolumAltDizini, bolumBaytlari, bolumBuild, bolumDosyasiYaz, bolumJsonOku, bolumJsonYaz,
  geciciBolum, geciciOnizlemeBolumu, type AracOrtami,
} from "./araclar.js";
import { bolumKanali, bolumOlaylari, bolumOku, bolumlerKoku, type AnimasyonKanali } from "./bolumler.js";
import { bolumMedyalari } from "./medya.js";
import { SahneCiktisi, SahneKoduHatasi, sahneKoduYaz } from "./sahne-kodu.js";
import { Anlatim, ArastirmaCiktisi, Olgular, SeriKaydi, StilOnerileri, StilSecimi } from "./semalar.js";

type Bagimliliklar = AracOrtami & {
  ajan: Ajan;
  butunluk: Pick<Butunluk, "korumali" | "kilitli">;
  sira: Sira;
  yayin: Pick<OlayYayini, "yayinla">;
  kanallarKoku: string;
};
type UretimAjani = "bid_arastirma" | "bid_stil" | "bid_sahne" | "bid_metin";
type Anlatim = z.infer<typeof Anlatim>;
type Olgular = z.infer<typeof Olgular>;
type StilOnerileri = z.infer<typeof StilOnerileri>;
const Asama = z.enum(["arastirma", "stil", "sahne", "metin", "ucret"]);
type Asama = z.infer<typeof Asama>;
const Ucret = z.object({ ucretli_karakter: z.int().nonnegative(), onbellek_karakter: z.int().nonnegative() });
type Ucret = z.infer<typeof Ucret>;
const Kayit = z.object({
  asama: Asama,
  durum: z.string(),
  guncelleme: z.iso.datetime(),
  adimlar: z.array(z.object({ asama: Asama, durum: z.enum(["calisiyor", "bitti", "hata"]) })),
  karakter: z.string().optional(),
  stilId: z.string().nullable(),
  metinYazildi: z.boolean(),
  tahmin: Ucret.extend({ sha: z.string(), ses: z.string(), dil: z.string() }).nullable(),
  olaylar: z.array(OlaySemasi),
});
type Kayit = z.infer<typeof Kayit>;
type Koken = { seri: string; karakter: string; etkinlik: string; kapsam: Record<string, string> };

const KAYIT = ".arayuz-uretim.json";
const OLGULAR = "research/facts.json";
const ONERILER = "stil/oneriler.json";
const SECIM = "stil/secim.json";
const KANAL = "script/kanal.json";
const ANLATIM = "script/narration.json";
const SAY = "script/say.json";
const ONAY = "script/onay.json";
const KARE_ZAMANLARI = ["1", "5", "10"] as const;
const SES_EKSIK = "Cartesia ses kimliği kanal tanımında yok";

export class BolumUretimi {
  private readonly calisanlar = new Map<string, Kayit>();
  private readonly secimler = new Set<string>();

  constructor(private readonly b: Bagimliliklar) {}

  private baglam(kanal: AnimasyonKanali, bolum: string) {
    const kok = bolumlerKoku(this.b.kanallarKoku, kanal);
    const kunye = bolumOku(kanal, kok, bolum);
    return { kanal, kunye, ep: path.join(kok, bolum), anahtar: bolumKanali(kanal, bolum) };
  }

  private kayit({ ep, kunye, anahtar }: BolumBaglami): Kayit {
    const aktif = this.calisanlar.get(anahtar);
    if (aktif) return aktif;
    const onceki = Kayit.safeParse(bolumJsonOku(ep, KAYIT)).data;
    if (onceki) {
      if (onceki.durum === "sirada" || onceki.durum === "calisiyor") {
        onceki.durum = "hata";
        this.adimDurumu(onceki, "hata");
      }
      return onceki;
    }
    return {
      asama: "arastirma", durum: "bekliyor", guncelleme: new Date(kunye.olusturuldu).toISOString(),
      adimlar: [], stilId: null, metinYazildi: false, tahmin: null, olaylar: bolumOlaylari(kunye, 0),
    };
  }

  listele(kanal: AnimasyonKanali) {
    const kok = bolumlerKoku(this.b.kanallarKoku, kanal);
    if (!fs.existsSync(kok)) return [];
    const girdiler = fs.readdirSync(kok, { withFileTypes: true });
    const kokenler = new Map<string, { seri: string; karakter: string | null }>();
    for (const girdi of girdiler) {
      const seri = /^\.seri-(.+)\.json$/.exec(girdi.name)?.[1];
      if (!girdi.isFile() || seri === undefined || !adGecerli(seri)) continue;
      const kayit = SeriKaydi.safeParse(bolumJsonOku(kok, girdi.name)).data;
      if (kayit?.seri !== seri) continue;
      for (const { sira, bolum } of kayit.bolumler) {
        kokenler.set(bolum, { seri, karakter: kayit.plan?.bolumler.find((oge) => oge.sira === sira)?.karakter ?? null });
      }
    }
    return girdiler.flatMap((girdi) => {
      const bolum = girdi.name;
      if (!girdi.isDirectory() || !adGecerli(bolum)) return [];
      try {
        const b = this.baglam(kanal, bolum);
        const { asama, durum, guncelleme } = this.kayit(b);
        return [{ bolum, ...(kokenler.get(bolum) ?? { seri: b.kunye.seri ?? null, karakter: b.kunye.karakter ?? null }),
          sinif: b.kunye.sinif, asama, durum, guncelleme }];
      } catch (hata) {
        // Geçersiz veya kapalı bir bölüm, kanal listesindeki diğer bölümleri engellemez.
        if (hata instanceof Cakisma || hata instanceof Bulunamadi) return [];
        throw hata;
      }
    }).sort((a, b) => Date.parse(b.guncelleme) - Date.parse(a.guncelleme) || a.bolum.localeCompare(b.bolum));
  }

  oku(kanal: AnimasyonKanali, bolum: string) {
    const b = this.baglam(kanal, bolum);
    const kayit = this.kayit(b);
    const { asama, durum, adimlar } = kayit;
    const oneriler = this.oneriler(b, kayit);
    const secim = this.secim(b, kayit, oneriler);
    const { narration, sha } = this.metinOku(b, kayit);
    const tahmin = kayit.tahmin;
    const ucret = tahmin !== null && tahmin.sha === sha && tahmin.ses === kanal.ses?.cartesia_ses && tahmin.dil === kanal.dil
      ? this.ucretYaniti(tahmin) : null;
    return {
      bolum, kanal: kanal.kimlik, sinif: b.kunye.sinif, asama, durum, adimlar,
      stil: { oneriler, secim }, metin: { narration, sha, ucret },
      medya: bolumMedyalari(b.ep, bolum),
    };
  }

  olaylar(kanal: AnimasyonKanali, bolum: string, sonra: number): Olay[] {
    return this.kayit(this.baglam(kanal, bolum)).olaylar.filter((olay) => olay.sira > sonra);
  }

  baslat(kanal: AnimasyonKanali, bolum: string, koken: Koken): void {
    const b = this.baglam(kanal, bolum);
    const kayit = this.kayit(b);
    if (this.calisanlar.has(b.anahtar) || kayit.adimlar.length !== 0 || kayit.durum !== "bekliyor") return;
    kayit.karakter = koken.karakter;
    this.sirala(b, kayit, "arastirma", async (sinyal) => {
      const sinif = kanal.animasyon.siniflar?.[b.kunye.sinif];
      const arastirma = await this.ajan(b, kayit, "bid_arastirma", {
        ...koken, sinif: b.kunye.sinif, program_adi: sinif?.program_adi, dil: kanal.dil,
      }, ArastirmaCiktisi, sinyal);
      const facts = arastirma.facts.map((fact) => olguDogrulandi(fact) ? fact : { ...fact, status: "unknown" as const });
      bolumJsonYaz(b.ep, OLGULAR, facts);
      await this.factlint(facts, null, sinyal);
      this.adimDurumu(kayit, "bitti");
      this.olay(b, kayit, "adim", "araştırma doğrulandı");

      this.asamaBaslat(b, kayit, "stil");
      const lemoStilleri = this.lemoStilleri();
      const oneriler = await this.ajan(b, kayit, "bid_stil", {
        karakter: koken.karakter, dil: kanal.dil, lemo_stilleri: lemoStilleri,
        facts: facts.filter(olguDogrulandi), kanal: this.kanalOzeti(b),
      }, StilOnerileri, sinyal);
      if (oneriler.oneriler.some(({ lemo_stil }) => !lemoStilleri.includes(lemo_stil))) {
        throw new Error("lemo_stil klasörü bulunamadı");
      }
      await this.stilOnizle(b, oneriler, sinyal);
      this.adimDurumu(kayit, "bitti");
      kayit.durum = "bekliyor";
      this.olay(b, kayit, "kapi", "stil seçimi bekleniyor");
    });
  }

  async stilSec(kanal: AnimasyonKanali, bolum: string, id: string) {
    const b = this.baglam(kanal, bolum);
    const kayit = this.kayit(b);
    if (this.calisanlar.has(b.anahtar) || this.secimler.has(b.anahtar)) throw new Cakisma("bölüm işleniyor");
    const oneriler = this.oneriler(b, kayit);
    if (kayit.asama !== "stil" || kayit.durum !== "bekliyor" || oneriler.length === 0) throw new Cakisma("stil seçimi beklenmiyor");
    const oneri = oneriler.find((oge) => oge.id === id);
    if (!oneri) throw new GecersizGirdi("stil önerisi bulunamadı");
    this.secimler.add(b.anahtar);
    try {
      return await this.b.sira.ekle(`bid_stil_sec:${b.anahtar}`, async (sinyal) => {
        this.kilitDenetle(sinyal);
        this.baglam(kanal, bolum);
        const sonuc = await animasyonAraci(this.b, "stil_sec.py", [b.ep, id, "--secen", "kullanici"], sinyal);
        try {
          aracCiktisi("stil_sec.py", sonuc);
        } catch (hata) {
          if (sonuc.kod === 1 && hata instanceof Error) throw new Cakisma(hata.message);
          throw hata;
        }
        this.kilitDenetle(sinyal);
        kayit.stilId = id;
        const secim = this.secim(b, kayit, oneriler);
        if (secim === null) throw new Error("stil_sec.py geçerli bir stil seçimi bırakmadı");
        this.olay(b, kayit, "kapi", "stil seçildi");
        this.metinSirala(b, kayit, undefined, true);
        return { secim };
      });
    } finally {
      this.secimler.delete(b.anahtar);
    }
  }

  metinDuzelt(kanal: AnimasyonKanali, bolum: string, not: string) {
    const b = this.baglam(kanal, bolum);
    const kayit = this.kayit(b);
    if (this.calisanlar.has(b.anahtar) || this.secimler.has(b.anahtar)) throw new Cakisma("bölüm işleniyor");
    if (this.secim(b, kayit, this.oneriler(b, kayit)) === null) throw new Cakisma("önce stil seçilmeli");
    if (kayit.asama === "sahne") throw new Cakisma("sahne kodu denetimden geçmedi");
    if (!bolumAltDizini(b.ep, "script")) throw new Error("metin onayı geçersiz kılınamadı");
    fs.rmSync(path.join(b.ep, ONAY), { force: true });
    this.metinSirala(b, kayit, not);
    return { kabul: true };
  }

  private metinSirala(b: BolumBaglami, kayit: Kayit, not?: string, sahneyiYenile = false): void {
    const sahneGerekli = sahneyiYenile || !kayit.adimlar.some(({ asama, durum }) => asama === "sahne" && durum === "bitti");
    this.sirala(b, kayit, sahneGerekli ? "sahne" : "metin", async (sinyal) => {
      const secim = this.secim(b, kayit, this.oneriler(b, kayit));
      if (secim === null) throw new Cakisma("önce stil seçilmeli");
      if (sahneGerekli) {
        await this.sahne(b, kayit, secim.lemo_stil, sinyal);
        this.adimDurumu(kayit, "bitti");
        this.olay(b, kayit, "adim", "sahne denetlendi ve önizleme kareleri hazır");
        this.asamaBaslat(b, kayit, "metin");
      }
      if (not !== undefined) this.olay(b, kayit, "durum", "metin onayı geçersiz");
      const facts = Olgular.parse(bolumJsonOku(b.ep, OLGULAR)).filter(olguDogrulandi);
      const anlatim = await this.ajan(b, kayit, "bid_metin", {
        dil: b.kanal.dil, facts, secim, kanal: this.kanalOzeti(b),
        ...(not === undefined ? {} : { duzeltme: { not, onceki: this.metinOku(b, kayit).narration } }),
      }, Anlatim, sinyal);
      const izinliOlgular = new Set(facts.map(({ id }) => id));
      for (const [sira, satir] of anlatim.lines.entries()) {
        const kanca = sira === 0 && satir.id === "hook";
        const kapanis = sira === anlatim.lines.length - 1 && satir.id === "end";
        if (satir.facts.length === 0 && !kanca && !kapanis) throw new Error(`olgusuz anlatım satırı: ${satir.id}`);
        if (satir.facts.some((id) => !izinliOlgular.has(id))) throw new Error(`doğrulanmamış olguya bağlı satır: ${satir.id}`);
      }
      await this.factlint(facts, anlatim, sinyal);
      this.kilitDenetle(sinyal);
      bolumJsonYaz(b.ep, ANLATIM, anlatim);
      kayit.metinYazildi = true;
      kayit.tahmin = null;
      this.adimDurumu(kayit, "bitti");
      this.olay(b, kayit, "adim", "metin doğrulandı");
      this.asamaBaslat(b, kayit, "ucret");
      const ses = b.kanal.ses?.cartesia_ses;
      if (!ses) {
        this.adimDurumu(kayit, "bitti");
        kayit.durum = SES_EKSIK;
        this.olay(b, kayit, "durum", SES_EKSIK);
        return;
      }
      const { sha } = this.metinOku(b, kayit);
      if (sha === null) throw new Error("anlatım veya telaffuz dosyası okunamadı");
      const tahmin = await animasyonAraci(this.b, "tts_cartesia.py", ["tahmin", b.ep, "--voice", ses, "--lang", b.kanal.dil], sinyal);
      const cikti = aracCiktisi("tts_cartesia.py", tahmin);
      const eslesen = /^tahmin: (\d+) ücretli karakter \(önbellekte (\d+)\) · Cartesia ≈ 1 kredi\/karakter\s*$/m.exec(cikti);
      const sayilar = Ucret.safeParse({ ucretli_karakter: Number(eslesen?.[1]), onbellek_karakter: Number(eslesen?.[2]) });
      if (!sayilar.success) throw new Error("tts_cartesia.py geçerli karakter tahmini döndürmedi");
      if (sha !== this.metinOku(b, kayit).sha) throw new Cakisma("ücret tahmini sırasında metin değişti");
      this.kilitDenetle(sinyal);
      kayit.tahmin = { ...sayilar.data, sha, ses, dil: b.kanal.dil };
      this.adimDurumu(kayit, "bitti");
      kayit.durum = "hazir";
      this.olay(b, kayit, "durum", "ücret tahmini hazır");
    });
  }

  private async sahne(b: BolumBaglami, kayit: Kayit, stil: string, sinyal: AbortSignal): Promise<void> {
    if (!this.lemoStilleri().includes(stil)) throw new Reddedildi("seçili lemo stil dizini bulunamadı");
    const stilDizini = path.join(this.b.depo, "animasyon/lemo-opuscar/styles", stil);
    const stilKilavuzu = { "STYLE.md": this.ajanDosyasi(stilDizini, "STYLE.md") };
    const anlatimVar = fs.lstatSync(path.join(b.ep, ANLATIM), { throwIfNoEntry: false }) !== undefined;
    const okunur = okunurYollar("bid_sahne", b.ep, { kontrolDahil: false, sahne: { stilDizini, anlatimVar } });
    const karakter = kayit.karakter ?? b.kunye.karakter ?? this.listele(b.kanal).find(({ bolum }) => bolum === b.kunye.bolum)?.karakter;
    let sonRed: string | undefined;
    for (let tur = 1; tur <= 2; tur++) {
      const dosyalar = Object.fromEntries(okunur.filter((yol) => yol !== stilDizini).map((yol) => {
        const alt = path.relative(b.ep, yol);
        return [alt, this.ajanDosyasi(b.ep, alt)];
      }));
      try {
        const cikti = await this.ajan(b, kayit, "bid_sahne", {
          karakter, dil: b.kanal.dil, dosyalar, stil_kilavuzu: stilKilavuzu,
          ...(sonRed === undefined ? {} : { son_red: sonRed }),
        }, SahneCiktisi, sinyal, okunur, [stilDizini]);
        this.baglam(b.kanal, b.kunye.bolum);
        sahneKoduYaz(b.ep, cikti);
        await this.sahneOnizle(b, cikti, sinyal);
        return;
      } catch (hata) {
        this.kilitDenetle(sinyal);
        if (tur === 2 || !(hata instanceof SahneKoduHatasi || hata instanceof AjanCiktiHatasi || hata instanceof z.ZodError)) throw hata;
        sonRed = hata.message.replace(/\s+/gu, " ").slice(0, 500);
        this.adimDurumu(kayit, "hata");
        this.olay(b, kayit, "hata", sonRed);
        this.asamaBaslat(b, kayit, "sahne");
      }
    }
  }

  private ajanDosyasi(kok: string, alt: string): string {
    const baytlar = bolumBaytlari(kok, alt);
    if (baytlar === null) throw new Reddedildi(`ajan girdi dosyası okunamadı: ${alt}`);
    return baytlar.toString("utf8");
  }

  private async sahneOnizle(b: BolumBaglami, cikti: z.infer<typeof SahneCiktisi>, sinyal: AbortSignal): Promise<void> {
    await geciciOnizlemeBolumu(this.b.depo, async (ep) => {
      // Şablon anlatımı kaynak iddiası taşımayan bir önizlemedir. Gerçek olgular ve
      // metin kendi factlint adımlarında denetlenir. Bölümün onayı ve sesi kopyalanmaz.
      this.sablonKopyala(ep);
      bolumJsonYaz(ep, "bolum.json", { profil: b.kanal.animasyon.profil });
      bolumDosyasiYaz(ep, KANAL, this.ajanDosyasi(b.ep, KANAL));
      bolumDosyasiYaz(ep, SECIM, this.ajanDosyasi(b.ep, SECIM));
      sahneKoduYaz(ep, cikti);
      const kontrol = await bolumBuild(this.b, ep, ["check"], sinyal);
      try {
        aracCiktisi("build.sh check", kontrol);
      } catch (hata) {
        if (hata instanceof Error) throw new SahneKoduHatasi(hata.message, { cause: hata });
        throw hata;
      }
      this.kilitDenetle(sinyal);
      aracCiktisi("build.sh kare", await bolumBuild(this.b, ep, ["kare", ...KARE_ZAMANLARI], sinyal));
      this.kilitDenetle(sinyal);
      const kareler = KARE_ZAMANLARI.map((t) => {
        const alt = `review/kare/t_${t}.jpg`;
        const kare = bolumBaytlari(ep, alt, 8 * 1024 * 1024);
        if (!kare?.length) throw new Error(`build.sh örnek kare bırakmadı: ${t}`);
        return { alt, kare };
      });
      this.baglam(b.kanal, b.kunye.bolum);
      for (const { alt, kare } of kareler) bolumDosyasiYaz(b.ep, alt, kare);
    });
  }

  private metinOku(b: BolumBaglami, kayit: Kayit) {
    if (!kayit.metinYazildi) return { narration: null, sha: null };
    const ham = bolumBaytlari(b.ep, ANLATIM);
    const say = bolumBaytlari(b.ep, SAY);
    if (ham === null || (say === null && bolumAltDizini(b.ep, "script") &&
      fs.lstatSync(path.join(b.ep, SAY), { throwIfNoEntry: false }) !== undefined)) return { narration: null, sha: null };
    try {
      const narration = Anlatim.parse(JSON.parse(ham.toString("utf8")));
      const sha = createHash("sha256").update(ham).update("\0").update(say ?? "").digest("hex");
      return { narration, sha };
    } catch {
      return { narration: null, sha: null };
    }
  }

  private ucretYaniti({ ucretli_karakter, onbellek_karakter }: Ucret) {
    const ayar = z.object({ seslendir: z.object({ cartesia_karakter_ucreti: z.object({
      deger_1000_karakter: z.number().nonnegative(), para_birimi: z.string().trim().min(1),
    }) }) }).safeParse(bolumJsonOku(this.b.depo, "ayar.json")).data?.seslendir.cartesia_karakter_ucreti;
    const deger = ayar ? ucretli_karakter / 1000 * ayar.deger_1000_karakter : null;
    return { ucretli_karakter, onbellek_karakter,
      tahmini_tutar: ayar && deger !== null && Number.isFinite(deger) ? { deger, para_birimi: ayar.para_birimi } : null };
  }

  private oneriler(b: BolumBaglami, kayit: Kayit) {
    if (!kayit.adimlar.some((adim) => adim.asama === "stil" && adim.durum === "bitti")) return [];
    return StilOnerileri.safeParse(bolumJsonOku(b.ep, ONERILER)).data?.oneriler ?? [];
  }

  private secim(b: BolumBaglami, kayit: Kayit, oneriler: StilOnerileri["oneriler"]) {
    if (kayit.stilId === null) return null;
    const secim = StilSecimi.safeParse(bolumJsonOku(b.ep, SECIM)).data;
    const oneri = oneriler.find(({ id }) => id === kayit.stilId);
    return oneri && secim && secim.id === oneri.id && secim.ad === oneri.ad && secim.lemo_stil === oneri.lemo_stil &&
      JSON.stringify(secim.palet) === JSON.stringify(oneri.palet) ? secim : null;
  }

  private kanalOzeti(b: BolumBaglami) {
    return z.object({
      program_adi: z.string(), kapanis_kunyesi: z.string(), profil: z.record(z.string(), z.unknown()),
      marka_paleti: z.record(z.string(), z.string()).optional(),
    }).parse(bolumJsonOku(b.ep, KANAL));
  }

  private lemoStilleri(): string[] {
    const kok = path.join(this.b.depo, "animasyon/lemo-opuscar/styles");
    if (gercekYol(kok) !== kok) throw new Reddedildi("lemo stil dizini reddedildi");
    return fs.readdirSync(kok, { withFileTypes: true })
      .filter((girdi) => girdi.isDirectory() && /^[a-z0-9_-]+$/.test(girdi.name)).map(({ name }) => name).sort();
  }

  private async stilOnizle(b: BolumBaglami, oneriler: StilOnerileri, sinyal: AbortSignal): Promise<void> {
    await geciciBolum(async (ep) => {
      this.sablonKopyala(ep);
      bolumJsonYaz(ep, "bolum.json", { profil: b.kanal.animasyon.profil });
      bolumJsonYaz(ep, KANAL, this.kanalOzeti(b));
      bolumJsonYaz(ep, ONERILER, oneriler);
      aracCiktisi("stil_oner.py", await animasyonAraci(this.b, "stil_oner.py", [ep], sinyal));
      this.kilitDenetle(sinyal);
      const kareler = oneriler.oneriler.map(({ id }) => {
        const alt = `review/stil/${id}.jpg`;
        const kare = bolumBaytlari(ep, alt, 8 * 1024 * 1024);
        if (!kare?.length) throw new Error(`stil_oner.py örnek kare bırakmadı: ${id}`);
        return { alt, kare };
      });
      for (const { alt, kare } of kareler) bolumDosyasiYaz(b.ep, alt, kare);
      bolumJsonYaz(b.ep, ONERILER, oneriler);
    });
  }

  private sablonKopyala(ep: string): void {
    // Araçların Node'da yüklediği dosyalar yalnız depo şablonundan gelir.
    fs.cpSync(path.join(this.b.depo, "animasyon/sablon"), ep, {
      recursive: true, filter: (yol) => {
        const st = fs.lstatSync(yol);
        return st.isDirectory() || (st.isFile() && st.nlink === 1);
      },
    });
    for (const font of ["Montserrat.ttf", "Montserrat-OFL.txt"]) {
      const baytlar = bolumBaytlari(this.b.depo, `montaj/font/${font}`);
      if (baytlar === null) throw new Error(`şablon fontu okunamadı: ${font}`);
      bolumDosyasiYaz(ep, `fonts/${font}`, baytlar);
    }
  }

  private async factlint(facts: Olgular, anlatim: Anlatim | null, sinyal: AbortSignal): Promise<void> {
    await geciciBolum(async (ep) => {
      const satirlar = anlatim?.lines ?? [];
      // The linter expects a schedule and facts on every narration line; the API checks
      // the hook and ending separately. Their visible and spoken numbers still get linted.
      bolumJsonYaz(ep, OLGULAR, facts);
      bolumJsonYaz(ep, ANLATIM, { lines: satirlar.filter(({ facts }) => facts.length > 0) });
      bolumJsonYaz(ep, "script/lines.json", { lines: satirlar.flatMap(({ id, text, say }) =>
        say === undefined ? [{ id, text }] : [{ id, text }, { id, text: say }]) });
      aracCiktisi("factlint.py", await animasyonAraci(this.b, "factlint.py", [ep], sinyal));
      this.kilitDenetle(sinyal);
    });
  }

  private async ajan<T>(
    b: BolumBaglami, kayit: Kayit, asama: UretimAjani, girdi: unknown, sema: z.ZodType<T>, sinyal: AbortSignal,
    okunur = okunurYollar(asama, b.ep, { kontrolDahil: false }), ekKorunan: string[] = [],
  ): Promise<T> {
    for (const yol of okunur) {
      if (ekKorunan.includes(yol)) continue;
      if (bolumBaytlari(b.ep, path.relative(b.ep, yol)) === null) throw new Reddedildi("ajan girdi dosyası okunamadı");
    }
    const olay = ajanOlaySuzgeci(() => new Date(), (ileti) => {
      this.b.yayin.yayinla(b.anahtar, { sira: NUMARASIZ_OLAY, zaman: new Date().toISOString(), tur: "ajan", ileti });
    });
    const { cikti } = await this.b.butunluk.korumali([], () => this.b.ajan.calistir({
      asama, girdi, sema, calismaDizini: this.b.depo, okunur, oturum: null, sinyal, olay,
    }), [b.ep, path.join(this.b.depo, "animasyon/sablon"), ...ekKorunan]);
    this.kilitDenetle(sinyal);
    return sema.parse(cikti);
  }

  private sirala(b: BolumBaglami, kayit: Kayit, asama: Asama, is: (sinyal: AbortSignal) => Promise<void>): void {
    kayit.asama = asama;
    kayit.durum = "sirada";
    kayit.guncelleme = new Date().toISOString();
    this.calisanlar.set(b.anahtar, kayit);
    void this.b.sira.ekle(`bid_${asama}:${b.anahtar}`, async (sinyal) => {
      try {
        this.kilitDenetle(sinyal);
        this.baglam(b.kanal, b.kunye.bolum);
        this.asamaBaslat(b, kayit, asama);
        await is(sinyal);
      } catch (hata) {
        kayit.durum = "hata";
        this.adimDurumu(kayit, "hata");
        if (hata instanceof KapiIhlali) {
          kayit.stilId = null;
          kayit.metinYazildi = false;
          kayit.tahmin = null;
          if (kayit.asama === "sahne" || kayit.asama === "metin" || kayit.asama === "ucret") {
            kayit.asama = "stil";
            kayit.durum = "bekliyor";
          }
        }
        const ileti = hata instanceof Error ? hata.message.replace(/\s+/g, " ").slice(0, 500) : "bölüm adımı tamamlanamadı";
        this.olay(b, kayit, "hata", ileti);
      }
    }).catch(() => {}).finally(() => {
      if (!this.b.butunluk.kilitli) this.calisanlar.delete(b.anahtar);
    });
  }

  private kilitDenetle(sinyal: AbortSignal): void {
    if (this.b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    sinyal.throwIfAborted();
  }

  private asamaBaslat(b: BolumBaglami, kayit: Kayit, asama: Asama): void {
    kayit.asama = asama;
    kayit.durum = "calisiyor";
    this.adimDurumu(kayit, "calisiyor");
    this.olay(b, kayit, "adim", `${asama} başladı`);
  }

  private adimDurumu(kayit: Kayit, durum: Kayit["adimlar"][number]["durum"]): void {
    const adim = kayit.adimlar.find((oge) => oge.asama === kayit.asama);
    if (adim) adim.durum = durum;
    else kayit.adimlar.push({ asama: kayit.asama, durum });
  }

  private olay(b: BolumBaglami, kayit: Kayit, tur: Olay["tur"], ileti: string): void {
    const zaman = new Date().toISOString();
    const olay: Olay = { sira: (kayit.olaylar.at(-1)?.sira ?? 0) + 1, zaman, tur, ileti };
    kayit.guncelleme = zaman;
    kayit.olaylar = [...kayit.olaylar.slice(-199), olay];
    if (!this.b.butunluk.kilitli && this.baglam(b.kanal, b.kunye.bolum).ep === b.ep) bolumJsonYaz(b.ep, KAYIT, kayit);
    this.b.yayin.yayinla(b.anahtar, olay);
  }
}

type BolumBaglami = ReturnType<BolumUretimi["baglam"]>;

function olguDogrulandi(fact: Olgular[number]): boolean {
  const alanlar = new Set(fact.sources.map(({ url }) => getDomain(new URL(url).hostname)).filter(Boolean));
  return fact.status !== "unknown" && alanlar.size >= 2;
}
