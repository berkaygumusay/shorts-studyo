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
import { adGecerli, gercekYol, goreliYolGecerli } from "../yollar.js";
import {
  animasyonAraci, aracCiktisi, bolumAltDizini, bolumBaytlari, bolumBuild, bolumDosyasiYaz, bolumJsonOku, bolumJsonYaz,
  geciciBolum, geciciOnizlemeBolumu, type AracOrtami,
} from "./araclar.js";
import { bolumKanali, bolumOlaylari, bolumOku, bolumlerKoku, type AnimasyonKanali } from "./bolumler.js";
import { bolumMedyaYaniti, bolumMedyalari, duzBolumMedyasi, OCR_RET_YOLU, ocrRetAnahtari } from "./medya.js";
import { BolumPaketi, ciktilar, paketOlustur } from "./paket.js";
import { SahneCiktisi, SahneKoduHatasi, sahneKoduYaz } from "./sahne-kodu.js";
import { Anlatim, ArastirmaCiktisi, Okunus, Olgular, SeriKaydi, StilOnerileri, StilSecimi } from "./semalar.js";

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
const YAPIM_ADIMLARI = ["ses", "zamanlama", "muzik", "yapim", "ocr", "karistir", "paket"] as const;
const Asama = z.enum(["arastirma", "stil", "sahne", "metin", "ucret", ...YAPIM_ADIMLARI]);
const Zamanlama = z.object({ dur: z.number().positive(), mode: z.literal("voice") });
const OcrRetKaresi = z.string().regex(OCR_RET_YOLU).nullable().optional();
const OcrNedeni = z.object({
  tur: z.enum(["onaysiz", "eksik_cumle", "alan_disi", "kunye_yok", "sablon_degismis"]),
  t: z.number().nonnegative().nullable(), metin: z.string().min(1), ayrinti: z.string().min(1), kare: OcrRetKaresi,
});
const OcrEkleri = z.object({
  kip: z.enum(["katman", "texts", "fark"]).optional(),
  uyarilar: z.array(z.object({ tur: z.enum(["bindirme_ocr", "sablon_ocr"]), id: z.string().min(1), eksik: z.string().min(1) })).optional(),
});
const OcrRaporu = OcrEkleri.extend({
  gecit: z.boolean().optional(), sahne_sha256: z.string().regex(/^[a-f0-9]{64}$/u).nullable().optional(),
  gecti: z.boolean(), nedenler: z.array(OcrNedeni), kare_sayisi: z.int().nonnegative(), sure_sn: z.number().nonnegative(),
  hata: z.string().min(1).optional(),
});
const OCR_TURLERI = { onaysiz: "onaysiz", eksik_cumle: "eksik", alan_disi: "guvenli_alan", kunye_yok: "kunye", sablon_degismis: "sablon_degismis" } as const;
const OcrBulgusu = OcrNedeni.pick({ t: true, metin: true }).extend({
  tur: z.enum(OCR_TURLERI), ileti: z.string().min(1), kare: OcrRetKaresi,
});
type OcrBulgusu = z.infer<typeof OcrBulgusu>;
const OcrKaydi = OcrEkleri.extend({
  durum: z.enum(["yok", "gecti", "ret", "yapilamadi"]), zaman: z.iso.datetime().nullable(),
  kare_sayisi: z.int().nonnegative(), bulgular: z.array(OcrBulgusu),
});
const OcrSaniye = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });
const SahneIsareti = z.object({ sha256: z.object({ "sahne.js": z.string(), "kapak.js": z.string() }) });
const Onay = z.object({ metin_sha256: z.string(), onaylayan: z.literal("kullanici"), tarih: z.iso.datetime({ offset: true }) });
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
  onaySha: z.string().optional(),
  sahneSha: z.string().optional(),
  ocr: OcrKaydi.nullable().default(null),
  ocrDuzeltildi: z.boolean().optional(),
  muzikSecildi: z.boolean().optional(),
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
const ZAMANLAMA = "script/lines.json";
const PAKET = "paket.json";
const SAHNE_VIDEO = "review/sahne.mp4";
const KAPAK_SAHNE = "review/kapak-sahne.png";
const EKRAN_METINLERI = "script/texts.json";
const BINDIRME_TEXTS = "review/bindirme-texts.json";
const BINDIRME_KARELERI = "review/bindirme-ocr";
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
      adimlar: [], stilId: null, metinYazildi: false, tahmin: null, ocr: null, olaylar: bolumOlaylari(kunye, 0),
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
    const oneriler = this.oneriler(b, kayit);
    const secim = this.secim(b, kayit, oneriler);
    const { okunusHatasi, ...metin } = this.metinOku(b, kayit);
    const asama = okunusHatasi ? "metin" : kayit.asama;
    const durum = okunusHatasi ? "hata" : kayit.durum;
    const adimlar = okunusHatasi
      ? kayit.adimlar.map((adim) => adim.asama === "metin" ? { ...adim, durum: "hata" as const } : adim)
      : kayit.adimlar;
    const tahmin = kayit.tahmin;
    const ucret = tahmin !== null && tahmin.sha === metin.sha && tahmin.ses === kanal.ses?.cartesia_ses && tahmin.dil === kanal.dil
      ? this.ucretYaniti(tahmin) : null;
    return {
      bolum, kanal: kanal.kimlik, sinif: b.kunye.sinif, asama, durum, adimlar,
      stil: { oneriler, secim }, metin: { ...metin, ucret },
      ocr: kayit.ocr && { ...kayit.ocr, bulgular: kayit.ocr.bulgular.map((bulgu) => ({
        ...bulgu, ...(bulgu.kare ? { kare: `/api/bolum/${bolum}/medya/${ocrRetAnahtari(bulgu.kare)}` } : {}),
      })) },
      medya: bolumMedyalari(b.ep, bolum, okunusHatasi ? null : this.paketOku(b, kayit)),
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
        kayit.ocr = null;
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
    delete kayit.onaySha;
    if (kayit.ocr !== null) {
      kayit.ocr = null;
      this.kaydiYaz(b, kayit);
    }
    this.metinSirala(b, kayit, not);
    return { kabul: true };
  }

  metinOnayla(kanal: AnimasyonKanali, bolum: string, sha: string, ucretliOnay: boolean | undefined) {
    const b = this.baglam(kanal, bolum);
    if (ucretliOnay !== true) throw new Reddedildi("Cartesia ücreti için açık onay gerekli", "ucretli_onay_gerekli");
    this.bosBolum(b);
    const kayit = this.kayit(b);
    this.sahneHazir(b, kayit);
    if (sha !== this.metinOku(b, kayit).sha) throw new Cakisma("metin değişti", "metin_degisti");
    const tahmin = kayit.tahmin;
    if (kayit.asama !== "ucret" || kayit.durum !== "hazir" || tahmin?.sha !== sha ||
        tahmin.ses !== kanal.ses?.cartesia_ses || tahmin.dil !== kanal.dil) {
      throw new Cakisma("güncel ücret tahmini gerekli", "on_kosul");
    }
    bolumJsonYaz(b.ep, ONAY, { metin_sha256: sha, onaylayan: "kullanici", tarih: new Date().toISOString() });
    kayit.onaySha = sha;
    kayit.ocrDuzeltildi = false;
    kayit.muzikSecildi = false;
    kayit.adimlar = kayit.adimlar.filter(({ asama }) => !(YAPIM_ADIMLARI as readonly string[]).includes(asama));
    kayit.asama = "ses";
    kayit.durum = "sirada";
    this.olay(b, kayit, "kapi", "metin ve Cartesia ücreti onaylandı");
    this.yapimSirala(b, kayit);
    return { kabul: true };
  }

  surdur(kanal: AnimasyonKanali, bolum: string, ucretliOnay?: boolean, metinSha?: string) {
    const b = this.baglam(kanal, bolum);
    this.bosBolum(b);
    const kayit = this.kayit(b);
    if (kayit.durum !== "hata") throw new Cakisma("sürdürülebilir bölüm adımı yok", "on_kosul");
    if (kayit.ocrDuzeltildi && kayit.ocr?.durum === "ret") {
      throw new Cakisma("Sahne OCR düzeltme hakkı kullanıldı", "on_kosul");
    }
    const { tahmin } = this.onayliMetin(b, kayit);
    if (!this.adimGecti(kayit, "ses")) {
      if (ucretliOnay !== true || !metinSha) throw new Reddedildi("Cartesia ücreti için açık onay gerekli", "ucretli_onay_gerekli");
      if (metinSha !== tahmin.sha) throw new Cakisma("onaylı metin değişti", "metin_degisti");
    }
    this.yapimSirala(b, kayit);
    return { kabul: true };
  }

  async muzikDegistir(kanal: AnimasyonKanali, bolum: string, kimlik: string, tekrarIzin: boolean) {
    const b = this.baglam(kanal, bolum);
    this.bosBolum(b);
    const kayit = this.kayit(b);
    if (!this.adimGecti(kayit, "zamanlama") || !ciktilar(this.b.depo, kanal).some(({ muzik }) => muzik)) {
      throw new Cakisma("müzikli profil ve ses zamanlaması gerekli", "on_kosul");
    }
    this.onayliMetin(b, kayit);
    const paket = this.paketOku(b, kayit);
    if (paket !== null) this.teslimleriDogrula(b.ep, paket);
    this.calisanlar.set(b.anahtar, kayit);
    try {
      return await this.b.sira.ekle(`bid_muzik_sec:${b.anahtar}`, async (sinyal) => {
        this.kilitDenetle(sinyal);
        this.baglam(kanal, bolum);
        this.onayliMetin(b, kayit);
        const sonuc = await animasyonAraci(this.b, "muzik_sec.py", [b.ep, kimlik, ...(tekrarIzin ? ["--tekrar-izin"] : [])], sinyal);
        try {
          aracCiktisi("muzik_sec.py", sonuc);
        } catch (hata) {
          if (sonuc.kod === 1 && hata instanceof Error) throw new Cakisma(hata.message);
          throw hata;
        }
        this.kilitDenetle(sinyal);
        kayit.muzikSecildi = true;
        if (paket !== null) {
          this.asamaBaslat(b, kayit, "karistir");
          try {
            await this.karistir(b.ep, sinyal);
            this.teslimleriDogrula(b.ep, paket);
            this.adimDurumu(kayit, "bitti");
            kayit.asama = "paket";
            kayit.durum = "bitti";
          } catch (hata) {
            kayit.durum = "hata";
            this.adimDurumu(kayit, "hata");
            this.olay(b, kayit, "hata", hata instanceof Error ? hata.message : "karışım tamamlanamadı");
            throw hata;
          }
        }
        this.olay(b, kayit, "adim", "müzik seçildi");
        return { kimlik };
      });
    } finally {
      this.calisanlar.delete(b.anahtar);
    }
  }

  medya(kanal: AnimasyonKanali, bolum: string, anahtar: string, range: string | undefined) {
    const b = this.baglam(kanal, bolum);
    const kayit = this.kayit(b);
    if (anahtar.startsWith("ocr-ret-") &&
        !kayit.ocr?.bulgular.some(({ kare }) => kare && ocrRetAnahtari(kare) === anahtar)) {
      throw new Bulunamadi("medya bulunamadı");
    }
    return bolumMedyaYaniti(b.ep, anahtar, range, this.paketOku(b, kayit));
  }

  yuklemeHedefi(kanal: AnimasyonKanali, bolum: string) {
    const b = this.baglam(kanal, bolum);
    return { anahtar: b.anahtar, olusturma: b.kunye.olusturuldu, ep: b.ep, paket: this.paketOku(b, this.kayit(b)) };
  }

  private paketOku(b: BolumBaglami, kayit: Kayit): BolumPaketi | null {
    if (kayit.durum !== "bitti" || kayit.asama !== "paket" || !this.adimGecti(kayit, "ocr")) return null;
    const sha = kayit.onaySha;
    if (sha === undefined || sha !== this.metinOku(b, kayit).sha ||
        sha !== Onay.safeParse(bolumJsonOku(b.ep, ONAY)).data?.metin_sha256) return null;
    return BolumPaketi.safeParse(bolumJsonOku(b.ep, PAKET)).data ?? null;
  }

  private bosBolum(b: BolumBaglami) {
    if (this.calisanlar.has(b.anahtar) || this.secimler.has(b.anahtar)) throw new Cakisma("bölüm işleniyor", "kullanimda");
  }

  private adimGecti(kayit: Kayit, aranan: Asama) {
    return kayit.adimlar.some(({ asama, durum }) => asama === aranan && durum === "bitti");
  }

  private sahneOzeti(ep: string, oncekiKayit = false) {
    const isaret = oncekiKayit ? SahneIsareti.safeParse(bolumJsonOku(ep, ".ajan-kodu")).data : undefined;
    const hash = createHash("sha256");
    for (const ad of ["sahne.js", "kapak.js"] as const) {
      const icerik = bolumBaytlari(ep, `src/${ad}`);
      if (icerik === null) return null;
      const ozet = createHash("sha256").update(icerik).digest("hex");
      if (oncekiKayit && isaret?.sha256[ad] !== ozet) return null;
      hash.update(ozet);
    }
    return hash.digest("hex");
  }

  private sahneHazir(b: BolumBaglami, kayit: Kayit) {
    const secim = this.secim(b, kayit, this.oneriler(b, kayit));
    const sha = this.sahneOzeti(b.ep);
    const kontrolSha = kayit.sahneSha ?? this.sahneOzeti(b.ep, true);
    if (!secim || !this.adimGecti(kayit, "sahne") || sha === null || kontrolSha !== sha) {
      throw new Cakisma("stil seçimi ve sahne kodu denetimi gerekli", "on_kosul");
    }
    return secim;
  }

  private onayliMetin(b: BolumBaglami, kayit: Kayit) {
    const secim = this.sahneHazir(b, kayit);
    const { sha, narration } = this.metinOku(b, kayit);
    const onay = Onay.safeParse(bolumJsonOku(b.ep, ONAY)).data;
    if (!sha || !narration || sha !== kayit.onaySha || sha !== onay?.metin_sha256) {
      throw new Cakisma("onaylı metin değişti", "metin_degisti");
    }
    const tahmin = kayit.tahmin;
    if (!tahmin || tahmin.sha !== sha || tahmin.ses !== b.kanal.ses?.cartesia_ses || tahmin.dil !== b.kanal.dil) {
      throw new Cakisma("ses ayarı veya ücret tahmini değişti", "on_kosul");
    }
    return { narration, secim, tahmin };
  }

  private yapimSirala(b: BolumBaglami, kayit: Kayit) {
    const ilk = !this.adimGecti(kayit, "ses") ? "ses" : !this.adimGecti(kayit, "zamanlama") ? "zamanlama" : "muzik";
    this.sirala(b, kayit, ilk, async (sinyal) => {
      const { tahmin, secim } = this.onayliMetin(b, kayit);
      if (ilk === "ses") {
        if (!bolumAltDizini(b.ep, "audio/voice/.cache", true)) throw new Reddedildi("ses dizini reddedildi");
        aracCiktisi("tts_cartesia.py", await animasyonAraci(this.b, "tts_cartesia.py",
          [b.ep, "--voice", tahmin.ses, "--lang", tahmin.dil], sinyal));
        this.adimTamamla(b, kayit, sinyal, "ses hazır");
        this.asamaBaslat(b, kayit, "zamanlama");
      }
      if (!this.adimGecti(kayit, "zamanlama")) {
        aracCiktisi("build.sh check", await bolumBuild(this.b, b.ep, ["check"], sinyal));
        Zamanlama.parse(bolumJsonOku(b.ep, ZAMANLAMA));
        this.adimTamamla(b, kayit, sinyal, "ses zamanlaması denetlendi");
        this.asamaBaslat(b, kayit, "muzik");
      }
      const teslimler = ciktilar(this.b.depo, b.kanal);
      if (teslimler.some(({ muzik }) => muzik) && !kayit.muzikSecildi) {
        await this.otomatikMuzik(b, sinyal);
        kayit.muzikSecildi = true;
      }
      this.adimTamamla(b, kayit, sinyal, "müzik adımı tamamlandı");
      const yap = async () => {
        kayit.ocr = { durum: "yok", zaman: null, kare_sayisi: 0, bulgular: [] };
        this.asamaBaslat(b, kayit, "yapim");
        await this.yap(b, kayit, teslimler, sinyal);
      };
      try {
        await yap();
      } catch (hata) {
        if (!(hata instanceof EkranMetniReddi) || kayit.ocrDuzeltildi) throw hata;
        this.kilitDenetle(sinyal);
        kayit.ocrDuzeltildi = true;
        this.adimDurumu(kayit, "hata");
        this.olay(b, kayit, "hata", hata.message);
        await this.sahne(b, kayit, secim.lemo_stil, sinyal, hata.metinler);
        await yap();
      }
    });
  }

  private async otomatikMuzik(b: BolumBaglami, sinyal: AbortSignal) {
    const { dur } = Zamanlama.parse(bolumJsonOku(b.ep, ZAMANLAMA));
    const liste = aracCiktisi("muzik_sec.py", await animasyonAraci(this.b, "muzik_sec.py", ["liste"], sinyal));
    for (const satir of liste.split("\n")) {
      const kayit = /^([a-z0-9][a-z0-9-]{0,63})  .*  \[([^\]]+) sn\]  (.*?)  \| bölümler: (.*)$/.exec(satir);
      if (!kayit) continue;
      const [, kimlik = "", sure, lisans = "", gecmis = ""] = kayit;
      const sureSn = Number(sure);
      if (!lisans.trim() || !Number.isFinite(sureSn) || sureSn < dur + 0.5 ||
          gecmis.split(", ").some((ep) => ep.startsWith(`${b.kanal.kimlik}/`) && ep !== `${b.kanal.kimlik}/${b.kunye.bolum}`)) continue;
      const sonuc = await animasyonAraci(this.b, "muzik_sec.py", [b.ep, kimlik], sinyal);
      if (sonuc.kod === 1) continue; // Araç lisansı, SHA'yı, türü ve tekrar kilidini de doğrular.
      aracCiktisi("muzik_sec.py", sonuc);
      return;
    }
    throw new Error("kanalda kullanılmamış, uygun lisanslı müzik bulunamadı");
  }

  private async yap(b: BolumBaglami, kayit: Kayit, teslimler: ReturnType<typeof ciktilar>, sinyal: AbortSignal) {
    const { narration } = this.onayliMetin(b, kayit);
    if (!bolumAltDizini(b.ep, "out", true)) throw new Reddedildi("yapım dizini reddedildi");
    await geciciOnizlemeBolumu(this.b.depo, async (ep) => {
      for (const alt of ["sahne.html", "kapak-sahne.html", ".ajan-kodu", KANAL, ANLATIM, OLGULAR, ONERILER, SECIM]) {
        bolumDosyasiYaz(ep, alt, this.ajanDosyasi(b.ep, alt));
      }
      const sablon = path.join(this.b.depo, "animasyon/sablon");
      bolumDosyasiYaz(ep, "build.sh", this.ajanDosyasi(sablon, "build.sh"));
      this.yerelLogoyuKopyala(b.ep, ep);
      for (const alt of [SAY, "events.json", EKRAN_METINLERI]) {
        const baytlar = bolumBaytlari(b.ep, alt);
        if (baytlar !== null) bolumDosyasiYaz(ep, alt, baytlar);
      }
      for (const alt of ["src", "fonts", "tools"]) {
        if (!bolumAltDizini(b.ep, alt)) throw new Reddedildi(`yapım girdisi reddedildi: ${alt}`);
        fs.cpSync(path.join(b.ep, alt), path.join(ep, alt), { recursive: true, filter: (yol) => {
          const st = fs.lstatSync(yol);
          if (st.isDirectory() || (st.isFile() && st.nlink === 1)) return true;
          throw new Reddedildi(`yapım girdisi reddedildi: ${alt}`);
        } });
      }
      if (!bolumAltDizini(b.ep, "audio/voice")) throw new Reddedildi("bölüm sesi okunamadı");
      // Onay yalnız insan ucunda yazılır. Gerçek künye, karışımda kanal geçmişini de çözer.
      for (const alt of [ONAY, "bolum.json", "audio"]) fs.symlinkSync(path.join(b.ep, alt), path.join(ep, alt));
      aracCiktisi("build.sh", await bolumBuild(this.b, ep, [], sinyal));
      this.adimTamamla(b, kayit, sinyal, "görüntü yapımı tamamlandı");
      this.asamaBaslat(b, kayit, "ocr");
      const { maliyet, sahneSha } = await this.ocr(b, kayit, ep, sinyal);
      this.adimTamamla(b, kayit, sinyal, `ekran metni doğrulandı (${maliyet})`);
      this.asamaBaslat(b, kayit, "karistir");
      await this.karistir(ep, sinyal);
      this.adimTamamla(b, kayit, sinyal, "platform sesleri doğrulandı");
      this.asamaBaslat(b, kayit, "paket");
      this.onayliMetin(b, kayit);
      const olgular = Olgular.parse(bolumJsonOku(b.ep, OLGULAR)).filter(olguDogrulandi);
      const paket = paketOlustur(teslimler, narration, olgular, b.kanal, kayit.karakter ?? narration.baslik);
      try {
        if (sahneSha256(ep) !== sahneSha) throw new Error("Sahne videosu OCR sonrasında değişti");
      } catch (hata) {
        if (kayit.ocr) kayit.ocr.durum = "yapilamadi";
        throw hata;
      }
      const medya = [...this.teslimleriDogrula(ep, paket), ...[SAHNE_VIDEO, KAPAK_SAHNE].map((alt) =>
        ({ alt, yol: duzBolumMedyasi(ep, alt).yol }))];
      for (const { alt, yol } of medya) {
        if (!bolumAltDizini(b.ep, path.dirname(alt), true)) throw new Reddedildi("teslim dizini reddedildi");
        fs.renameSync(yol, path.join(b.ep, alt));
      }
      // Keep the trusted samples with the scene layers for standalone OCR reruns.
      for (const alt of [BINDIRME_TEXTS, BINDIRME_KARELERI]) {
        const kaynak = path.join(ep, alt);
        const hedef = path.join(b.ep, alt);
        fs.rmSync(hedef, { force: true, recursive: alt === BINDIRME_KARELERI });
        if (fs.lstatSync(kaynak, { throwIfNoEntry: false })) fs.renameSync(kaynak, hedef);
      }
      bolumJsonYaz(b.ep, PAKET, paket);
      kayit.durum = "bitti";
      this.adimTamamla(b, kayit, sinyal, "yayın paketi hazır");
    }, path.join(b.ep, "out"));
  }

  private async ocr(b: BolumBaglami, kayit: Kayit, ep: string, sinyal: AbortSignal) {
    const zaman = new Date().toISOString();
    let kare_sayisi = 0;
    let maliyet: string | undefined;
    let ocrHatasi: string | undefined;
    let ekler: z.infer<typeof OcrEkleri> = {};
    try {
      for (const alt of [KANAL, ZAMANLAMA, ANLATIM]) {
        const asil = bolumBaytlari(b.ep, alt);
        if (!asil || !bolumBaytlari(ep, alt)?.equals(asil)) {
          throw new Error(`yapım girdisi denetlenen bölümle eşleşmedi: ${alt}`);
        }
      }
      duzBolumMedyasi(ep, KAPAK_SAHNE);
      const ekranMetinleri = bolumBaytlari(b.ep, EKRAN_METINLERI);
      if (ekranMetinleri && !bolumBaytlari(ep, EKRAN_METINLERI)?.equals(ekranMetinleri)) {
        throw new Error(`yapım girdisi denetlenen bölümle eşleşmedi: ${EKRAN_METINLERI}`);
      }
      const sahneSha = sahneSha256(ep);
      if (bolumAltDizini(b.ep, "review")) fs.rmSync(path.join(b.ep, "review/ocr-ret"), { force: true, recursive: true });
      const sonuc = await animasyonAraci(this.b, "ocr_metin_denetle.py", ["--bolum", ep], sinyal);
      const rapor = OcrRaporu.parse(JSON.parse(sonuc.out));
      ekler = OcrEkleri.parse(rapor);
      if (sonuc.kod === 2) ocrHatasi = rapor.hata;
      kare_sayisi = rapor.kare_sayisi;
      maliyet = `${kare_sayisi} kare, ${OcrSaniye.format(rapor.sure_sn)} sn`;
      if (sonuc.kod !== 2 && (rapor.kip !== "katman" || rapor.gecit !== true)) {
        throw new Error("Ajan kodlu bölüm için katman OCR geçidi gerekli");
      }
      if (sonuc.kod !== 2 && rapor.sahne_sha256 !== sahneSha) {
        throw new Error("OCR raporundaki sahne SHA-256 değeri eşleşmedi");
      }
      if (sonuc.kod === 0 && rapor.gecti && rapor.nedenler.length === 0 && kare_sayisi > 0) {
        kayit.ocr = { durum: "gecti", zaman, kare_sayisi, bulgular: [], ...ekler };
        return { maliyet, sahneSha };
      }
      if (sonuc.kod === 1 && !rapor.gecti && rapor.nedenler.length > 0) {
        this.kilitDenetle(sinyal);
        for (const kare of new Set(rapor.nedenler.flatMap(({ kare }) => kare ? [kare] : []))) {
          const baytlar = bolumBaytlari(ep, kare);
          if (!baytlar?.length) throw new Error(`OCR ret karesi okunamadı: ${kare}`);
          bolumDosyasiYaz(b.ep, kare, baytlar);
        }
        const bulgular = rapor.nedenler.map(ocrBulgusu);
        kayit.ocr = { durum: "ret", zaman, kare_sayisi, bulgular, ...ekler };
        throw new EkranMetniReddi(bulgular, maliyet);
      }
      aracCiktisi("ocr_metin_denetle.py", sonuc);
      throw new Error("OCR raporu ve çıkış kodu denetimden geçmedi");
    } catch (hata) {
      if (hata instanceof EkranMetniReddi) throw hata;
      kayit.ocr = { durum: "yapilamadi", zaman, kare_sayisi, bulgular: [], ...ekler };
      const ileti = maliyet ? `OCR yapılamadı (${maliyet})` : "OCR yapılamadı";
      const ayrinti = ocrHatasi ?? (hata instanceof Error ? hata.message : undefined);
      throw new Error(ayrinti ? `${ileti}. ${ayrinti}` : ileti, { cause: hata });
    }
  }

  private async karistir(ep: string, sinyal: AbortSignal) {
    aracCiktisi("karistir.sh", await animasyonAraci(this.b, "karistir.sh", [ep], sinyal));
    this.kilitDenetle(sinyal);
  }

  private teslimleriDogrula(ep: string, paket: BolumPaketi) {
    return ["publish/final.mp4", paket.kapak, "review/contact.jpg", ...Object.values(paket.platformlar)].map((alt) => {
      const { yol, st } = duzBolumMedyasi(ep, alt);
      if (st.size === 0) throw new Error(`boş teslim dosyası: ${alt}`);
      return { alt, yol };
    });
  }

  private adimTamamla(b: BolumBaglami, kayit: Kayit, sinyal: AbortSignal, ileti: string) {
    this.kilitDenetle(sinyal);
    this.adimDurumu(kayit, "bitti");
    this.olay(b, kayit, "adim", ileti);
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
      const { sha, okunusHatasi } = this.metinOku(b, kayit);
      if (okunusHatasi) throw new Error("script/say.json okunamadı veya geçersiz");
      if (sha === null) throw new Error("script/narration.json okunamadı veya geçersiz");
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

  private async sahne(b: BolumBaglami, kayit: Kayit, stil: string, sinyal: AbortSignal, ilkRed?: string): Promise<void> {
    if (!this.lemoStilleri().includes(stil)) throw new Reddedildi("seçili lemo stil dizini bulunamadı");
    const stilDizini = path.join(this.b.depo, "animasyon/lemo-opuscar/styles", stil);
    const stilKilavuzu = { "STYLE.md": this.ajanDosyasi(stilDizini, "STYLE.md") };
    const anlatimVar = fs.lstatSync(path.join(b.ep, ANLATIM), { throwIfNoEntry: false }) !== undefined;
    const okunur = okunurYollar("bid_sahne", b.ep, { kontrolDahil: false, sahne: { stilDizini, anlatimVar } });
    const karakter = kayit.karakter ?? b.kunye.karakter ?? this.listele(b.kanal).find(({ bolum }) => bolum === b.kunye.bolum)?.karakter;
    let sonRed = ilkRed;
    const azamiTur = ilkRed === undefined ? 2 : 1;
    for (let tur = 1; tur <= azamiTur; tur++) {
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
        if (ilkRed === undefined) sahneKoduYaz(b.ep, cikti);
        await this.sahneOnizle(b, cikti, sinyal);
        if (ilkRed !== undefined) sahneKoduYaz(b.ep, cikti);
        kayit.sahneSha = this.sahneOzeti(b.ep) ?? undefined;
        return;
      } catch (hata) {
        this.kilitDenetle(sinyal);
        if (tur === azamiTur || !(hata instanceof SahneKoduHatasi || hata instanceof AjanCiktiHatasi || hata instanceof z.ZodError)) throw hata;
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

  private yerelLogo(kaynak: string) {
    const { logo_svg: logo } = z.object({ logo_svg: z.string().optional() }).parse(bolumJsonOku(kaynak, KANAL));
    if (!logo || logo.trimStart().startsWith("<svg")) return;
    const yol = decodeURIComponent(logo.trim());
    const alt = path.posix.normalize(yol);
    if (/[?#]/u.test(logo) || yol.split("/").includes("..") || !goreliYolGecerli(alt) || !alt.endsWith(".svg")) {
      throw new Reddedildi("logo_svg bölüm içi yerel SVG olmalıdır");
    }
    const baytlar = bolumBaytlari(kaynak, alt);
    if (baytlar === null) throw new Reddedildi("bölüm logosu okunamadı");
    return { alt, baytlar };
  }

  private yerelLogoyuKopyala(kaynak: string, hedef: string): void {
    const logo = this.yerelLogo(kaynak);
    if (logo) bolumDosyasiYaz(hedef, logo.alt, logo.baytlar);
  }

  private async sahneOnizle(b: BolumBaglami, cikti: z.infer<typeof SahneCiktisi>, sinyal: AbortSignal): Promise<void> {
    await geciciOnizlemeBolumu(this.b.depo, async (ep) => {
      // Şablon anlatımı kaynak iddiası taşımayan bir önizlemedir. Gerçek olgular ve
      // metin kendi factlint adımlarında denetlenir. Bölümün onayı ve sesi kopyalanmaz.
      this.sablonKopyala(ep);
      bolumJsonYaz(ep, "bolum.json", { profil: b.kanal.animasyon.profil });
      bolumDosyasiYaz(ep, KANAL, this.ajanDosyasi(b.ep, KANAL));
      this.yerelLogoyuKopyala(b.ep, ep);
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
      try {
        aracCiktisi("build.sh proxy", await bolumBuild(this.b, ep, ["proxy"], sinyal));
      } catch (hata) {
        if (hata instanceof Error) throw new SahneKoduHatasi(hata.message, { cause: hata });
        throw hata;
      }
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
    const bos = { narration: null, okunus: null, sha: null, sha_girdileri: [], okunusHatasi: false };
    if (!kayit.metinYazildi) return bos;
    const ham = bolumBaytlari(b.ep, ANLATIM);
    if (ham === null) return bos;
    let narration: Anlatim;
    try {
      narration = Anlatim.parse(JSON.parse(ham.toString("utf8")));
    } catch {
      return bos;
    }

    const hataliOkunus = { ...bos, narration, okunusHatasi: true };
    try {
      const say = bolumBaytlari(b.ep, SAY);
      if (say === null && (!bolumAltDizini(b.ep, "script") ||
        fs.lstatSync(path.join(b.ep, SAY), { throwIfNoEntry: false }) !== undefined)) return hataliOkunus;

      let okunus: z.infer<typeof Okunus> | null = null;
      if (say !== null) {
        const veri = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(say));
        okunus = Okunus.parse(veri);
        // Ayrıştırıcının atladığı bir anahtar (ör. __proto__) özette kalmamalı.
        if (Object.keys(veri).length !== Object.keys(okunus).length) return hataliOkunus;
      }
      const sha = createHash("sha256").update(ham).update("\0").update(say ?? "").digest("hex");
      const sha_girdileri = say === null ? [ANLATIM] : [ANLATIM, SAY];
      return { narration, okunus, sha, sha_girdileri, okunusHatasi: false };
    } catch {
      return hataliOkunus;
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
      marka_paleti: z.record(z.string(), z.string()).optional(), logo_svg: z.string().optional(),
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
      this.yerelLogoyuKopyala(b.ep, ep);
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
        const ileti = hata instanceof EkranMetniReddi ? hata.message
          : hata instanceof Error ? hata.message.replace(/\s+/g, " ").slice(0, 500) : "bölüm adımı tamamlanamadı";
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

  private kaydiYaz(b: BolumBaglami, kayit: Kayit): void {
    if (!this.b.butunluk.kilitli && this.baglam(b.kanal, b.kunye.bolum).ep === b.ep) bolumJsonYaz(b.ep, KAYIT, kayit);
  }

  private olay(b: BolumBaglami, kayit: Kayit, tur: Olay["tur"], ileti: string): void {
    const zaman = new Date().toISOString();
    const olay: Olay = { sira: (kayit.olaylar.at(-1)?.sira ?? 0) + 1, zaman, tur, ileti };
    kayit.guncelleme = zaman;
    kayit.olaylar = [...kayit.olaylar.slice(-199), olay];
    this.kaydiYaz(b, kayit);
    this.b.yayin.yayinla(b.anahtar, olay);
  }
}

function sahneSha256(ep: string): string {
  const { yol, st } = duzBolumMedyasi(ep, SAHNE_VIDEO);
  if (st.size === 0) throw new Error("Sahne videosu boş");
  const fd = fs.openSync(yol, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const acik = fs.fstatSync(fd);
    if (!acik.isFile() || acik.nlink !== 1 || acik.dev !== st.dev || acik.ino !== st.ino) {
      throw new Error("Sahne videosu özet alınırken değişti");
    }
    const hash = createHash("sha256");
    const buffer = Buffer.alloc(1024 * 1024);
    for (let okunan = fs.readSync(fd, buffer); okunan > 0; okunan = fs.readSync(fd, buffer)) {
      hash.update(buffer.subarray(0, okunan));
    }
    return hash.digest("hex");
  } finally {
    fs.closeSync(fd);
  }
}

function ocrBulgusu({ tur, t, metin, ayrinti, kare }: z.infer<typeof OcrNedeni>): OcrBulgusu {
  const alinti = `“${metin.replace(/[\s\p{Cc}\p{Cf}]+/gu, " ").trim().slice(0, 240)}”`;
  const zaman = t === null ? " (kapak)" : ` (${OcrSaniye.format(t)} sn)`;
  const onaysizAyrinti = ["Belirsiz yazı", "Farklı cümlelerden birleşik yazı",
    "Bindirmede onaysız yazı", "Ajan yazısı bindirmeye taşıyor"].includes(ayrinti);
  const iletiler = {
    onaysiz: `${onaysizAyrinti ? ayrinti : "Onaysız yazı"}: ${alinti}${zaman}`,
    alan_disi: `${ayrinti === "OCR kutusu geçersiz" ? ayrinti : "Güvenli alan dışında yazı"}: ${alinti}${zaman}`,
    eksik_cumle: `${ayrinti}: ${alinti}`,
    kunye_yok: `${ayrinti}: ${alinti}`,
    sablon_degismis: `${ayrinti}: ${alinti}`,
  };
  return { tur: OCR_TURLERI[tur], t, metin, ileti: iletiler[tur], ...(kare === undefined ? {} : { kare }) };
}

class EkranMetniReddi extends Error {
  readonly metinler: string;

  constructor(bulgular: OcrBulgusu[], maliyet: string) {
    const metinler = [...new Set(bulgular.map(({ ileti }) => ileti))].join("\n").slice(0, 2000);
    super(`${metinler}\nOCR: ${maliyet}`);
    this.metinler = `${metinler}\nYazıya benzeyen süs kullanma.`;
  }
}

type BolumBaglami = ReturnType<BolumUretimi["baglam"]>;

function olguDogrulandi(fact: Olgular[number]): boolean {
  const alanlar = new Set(fact.sources.map(({ url }) => getDomain(new URL(url).hostname)).filter(Boolean));
  return fact.status !== "unknown" && alanlar.size >= 2;
}
