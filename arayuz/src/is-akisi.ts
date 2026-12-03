import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { type Ajan, type AjanAsamasi } from "./ajan.js";
import { KILIT_ILETISI, type Butunluk, type Izin } from "./butunluk.js";
import { CEKIM_YENIDEN_DOSYASI, CekimYenilemesi, cekimYenidenBekliyor, cekimYenidenSonucuYaz } from "./cekim-yeniden.js";
import { CEKIMLER_AZAMI, cekimlerOku, donmusTabloOku, guvenliIsDizini, kaynakAnaliziOkuyucu, tabloKaynaklariVar, videoKimligi } from "./cekimler-oku.js";
import { cekimMuziginiHazirla, cekimleriDogrula, cekimleriKur, ffprobeBoyut, ffprobeSure, metinKontrol, metniDondur, onayliMetniDogrula, PaketHashtag, paketiKur, sfxDosyasi, type BoyutOlcer, type KapiUyarisi, type SureOlcer } from "./dondur.js";
import { adDeseni, kancayiAyir, kelimeAzamiOku, metinSorunu, oyunBilgisi, type OyunHam } from "./kanca.js";
import { gecis, isListele, isOku, isSiliniyor, isYaz, olayEkle, sifirla, taslakOku as taslakDosyasiOku, taslakYaz } from "./durum.js";
import { AjanCiktiHatasi, AjanOturumYokHatasi, AjanSinirHatasi, AltyapiHatasi, Bulunamadi, Cakisma, DiskDolu, GecersizGirdi, KapiIhlali, Kilitli, MotorHatasi, Reddedildi } from "./hatalar.js";
import { hazirlikAc, hazirlikKapat, hazirligiTasi, tasimaGunluguYolu, type HazirlikAlani } from "./hazirlik-alani.js";
import { ajanOlaySuzgeci, okunurYollar } from "./ajan-izinleri.js";
import { medyaYolu, SON_KARE_ALT_YOL } from "./medya.js";
import { etkinSfx, sfxKimliginiDogrula, type MarkaDurumu } from "./marka.js";
import { araSil, kaynaklariSil, type Motor, type MotorCanliBildirim } from "./motor.js";
import { MuzikDegisimi, MuzikDegisimSonuc, muzikDegisimPaketYolu, muzikDegisimSonucu, muzikDegisimSonucuYaz, muzikDegisimiBekliyor } from "./muzik-degisim.js";
import { muzikBilgisiOku, muzikIsaretiSha } from "./muzik.js";
import { gizliKarakterVar, KurguBakisiSemasi, KurguCiktisiSemasi, MetinCiktisiSemasi, MetinDenetimiSemasi, type KurguBakisi, type KurguCiktisi, type MetinCiktisi } from "./semalar.js";
import { sesZarfi } from "./ses-zarfi.js";
import { kaydetVeYayinla, YAZ_ONEKI, type OlayYayini, type Rezervasyon, type Sira } from "./sira.js";
import { depoAyariOku, stilKimliginiDogrula } from "./stiller.js";
import { surelerOlustur } from "./sureler.js";
import { ADIMLAR, ADIM_SURELERI_AZAMI, type Adim, type AdimSuresi, type IsKaydi, type Kesif, type Olay } from "./tipler.js";
import { duzDosyaOku } from "./duz-dosya.js";
import { ayiracMi, kontrolAyristir, maddeSatiri, SATIR_BAYT_AZAMI } from "./kontrol-raporu.js";
import { ihlaliSinifla, kurbanKaydi, KURBAN_ILETISI } from "./ihlal.js";
import { duzDosyayiKopyala, jsonOku, jsonYaz, paketiDegistir, yanKosuDizininiDenetle as taslakDizininiDenetle } from "./yan-kosu.js";
import { CekimYenidenSonuc, VARYANT_AD_SONEKI, VARYANT_DOSYASI, VaryantKimligi, varyantArtiklariniSil, varyantDosyasiniOku, varyantIsAdi, varyantMetni, varyantlariEskit, type CekimYenidenDurumu, type VaryantKaydi } from "./varyantlar.js";
import { anlatimZamanlariniDogrula, zamanAlanlariniEsle, zamanDizisiniEsle, zamanEsle } from "./varyant-zaman.js";
import type { UretimAyari } from "./uretim-ayari.js";
import { yayinPaketiOku, yayinMetniniGuncelle } from "./paketler.js";
import { YAYIN_VARYASYON_DOSYASI, YayinAjanCiktisi, yayinSecimiOku, yayinTaslagiOku } from "./yayin-verisi.js";
import { adGecerli, AZAMI_DISK_GB, gercekYol, icinde, isYolu, type Kokler } from "./yollar.js";

export type IsAkisiBagimliliklari = {
  k: Kokler;
  motor: Motor;
  ajan: Ajan;
  butunluk: Butunluk;
  sira: Sira;
  rezervasyon: Rezervasyon;
  yayin: OlayYayini;
  diskBosGb: () => number;
  onKosu?: { kok: string; motor: (k: Kokler) => Motor };
  isBitti?: () => void;
  saat?: () => Date;
  /** Keşif kaydını okur (keşif sınıfının `oku`'su enjekte edilir; bu sınıf ona bağımlı değildir). */
  kesifOku: (kimlik: string) => Kesif | null;
  /** Anlatım süresi ölçer (varsayılan ffprobe); testlerde enjekte edilir. */
  sureOlcer?: SureOlcer;
  /** Kanıt kartlı çekimlerde kaynak video boyutu ölçer (varsayılan ffprobe); testlerde enjekte edilir. */
  boyutOlcer?: BoyutOlcer;
  marka?: () => MarkaDurumu;
  uretimAyari?: Pick<UretimAyari, "durum">;
};

type AdayIsi = { ad: string; kayit: IsKaydi | null };

const AZAMI_AD = 64;

function isAdiKur(taban: string, sonek: string): string {
  const kes = (s: string, uzunluk: number): string => s.slice(0, uzunluk).replace(/-+$/u, "");
  let ad = kes(taban, AZAMI_AD - sonek.length) + sonek;
  const varyantSonu = VARYANT_AD_SONEKI.exec(ad)?.[0];
  if (varyantSonu) ad = kes(ad.slice(0, -varyantSonu.length), AZAMI_AD - varyantSonu.length - 2) + varyantSonu + "-k";
  if (!adGecerli(ad)) throw new GecersizGirdi(`geçersiz iş adı üretildi: ${ad}`);
  return ad;
}

const AZAMI_NOT = 500;
const AZAMI_METIN = 3000;
const KAYNAK_SAKLAMA_GB = 5;
const ON_KOSU_URETIM_ADIMLARI: ReadonlySet<Adim> = new Set(["sik", "zaman", "muzik", "kur", "kontrol"]);
const AZAMI_ANLATIM_SN = 59;
const OLAY_AZAMI = 200;
const NEDEN_AZAMI = 300;
const AZAMI_KONTROL_TURU = 3;
const AZAMI_ON_KAPI_TURU = 3;
const KAPI_UYARI_ONEKI = "ön kapı: ";
const RAPOR_AZAMI = 20_000;
const KARE_UYARI_AZAMI = 20;
/** Kurgu reddi ajana kırpılmadan (4000) gider; ekranda/olayda kısa kalır. Son bakış nedeni 500'de kalır. */
const SON_RED_AZAMI = 4000;
const BAKIS_AZAMI = 500;
const KARE_NEDEN_AZAMI = 200;
const KONU_DEGISTI = "konu değişti; keşfi yenile";
const YASAKLI_KARAKTER = /[\p{Cc}\p{Cf}\u2028\u2029]/gu;
const ZAMAN_DOSYASI = "zaman/anlatim.json";
const ZAMAN_AZAMI = 1024 * 1024;
const SfxYolu = z.object({ dosya: z.string().regex(/^ses\/sfx\/m-[a-z0-9]{10}\.wav$/u) });
const TASLAK_KAYNAK_YOK = "kaynak videolar silinmiş; taslak üretilemez";

const KalipSemasi = z.object({
  kimlik: z.string().regex(/^[a-z][a-z0-9-]{0,31}$/u),
  ad: z.string().trim().min(1),
  talimat: z.string().trim().min(1).max(300).regex(/^[^\p{Cc}\p{Cf}\u2028\u2029]+$/u),
});
const KalipEkseniSemasi = z.array(KalipSemasi).min(1).refine((l) => new Set(l.map((a) => a.kimlik)).size === l.length);
const KalipAyariSemasi = z.object({
  kurgu: z.object({ kaliplar: z.object({ acilis: KalipEkseniSemasi, ritim: KalipEkseniSemasi, kart: KalipEkseniSemasi }) }),
});
type KalipKatalogu = z.infer<typeof KalipAyariSemasi>["kurgu"]["kaliplar"];
const KALIP_EKSENLERI = ["acilis", "ritim", "kart"] as const;

function kalipKataloguOku(depo: string): KalipKatalogu | null {
  const sonuc = KalipAyariSemasi.safeParse(depoAyariOku(depo));
  return sonuc.success ? sonuc.data.kurgu.kaliplar : null;
}

const TaslakSonucSemasi = z.object({
  durum: z.enum(["hazir", "hata"]),
  cekimler_sha: z.string(),
  uretim: z.iso.datetime(),
  sure_ms: z.number().nonnegative(),
  genislik: z.number().int().positive().nullable(),
  yukseklik: z.number().int().positive().nullable(),
  hata: z.string().nullable(),
  muzik_sha: z.string().nullable().optional(),
});

export type TaslakDurumu = {
  durum: "yok" | "hazirlaniyor" | "hazir" | "eski" | "hata";
  cekimler_sha: string | null;
  uretim: string | null;
  sure_ms: number | null;
  genislik: number | null;
  yukseklik: number | null;
  hata?: string | null;
};

export type MuzikDegisimDurumu = Omit<z.infer<typeof MuzikDegisimSonuc>, "durum"> & {
  durum: "yok" | "sirada" | "calisiyor" | "bitti" | "hata";
  eskiyecek_varyant: number;
};

/** İşe ait üretim ve yan koşular aynı dosyaları kullanır. */
export function isKosusuVar(sira: Pick<Sira, "calisanlar" | "bekleyenler">, ad: string, haricEtiket?: string): boolean {
  return [...sira.calisanlar().map(({ etiket }) => etiket), ...sira.bekleyenler()].some((etiket) => {
    if (etiket === haricEtiket || etiket.startsWith(YAZ_ONEKI)) return false;
    const [tur, is] = etiket.split(":");
    return is === ad && tur !== "kesif" && tur !== "muzik";
  });
}

export { isSiliniyor, isSilmeGunluguYolu } from "./durum.js";

/** Koşu türü: hazırlık/üretim durdurulunca `durduruldu`; yan koşular (düzelt/denetle) `bekliyor`a döner. */
type Tur = "hazirlik" | "yan" | "uretim";
type Takip = { adim: Adim | null; asama: string; durumKoru?: boolean };
type KontrolSonucu = { gecti: boolean; rapor: string };
type OnKosuIlerlemesi = { ilerledi: boolean; kontrol?: KontrolSonucu };
type OnKosuSonucu = { alan: HazirlikAlani; ilkKayit: IsKaydi; kontrol?: KontrolSonucu };

function iptalHatasi(): Error {
  const e = new Error("iş iptal edildi");
  e.name = "AbortError";
  return e;
}

function kisalt(m: string): string {
  const tek = m.replace(/\s+/gu, " ").trim();
  return tek.length > OLAY_AZAMI ? tek.slice(0, OLAY_AZAMI) + "…" : tek;
}

/** Ajandan gelen serbest metin: denetim/biçim karakterleri atılır, uzunluk sınırlanır. */
function ajanMetniTemizle(m: string, azami = NEDEN_AZAMI): string {
  return m.replace(YASAKLI_KARAKTER, " ").replace(/\s+/gu, " ").trim().slice(0, azami);
}

function normalles(metin: string): string {
  return metin.replace(/\r\n?/g, "\n").trim();
}

const GECEN_DOSYALARI = ["paket.json", "KONTROL.md"];
const GECEN_EKLERI = ["kanca/*/cikti/*.mp4", "kanca/*/cekimler.json", "kontrol/*.jpg", "kontrol/kare-0.2.png"];

function gecenDosyaYolu(dizin: string, goreli: string): string {
  const dosya = path.resolve(dizin, goreli);
  if (path.isAbsolute(goreli) || dosya === dizin || !icinde(dosya, dizin) ||
      gercekYol(path.dirname(dosya)) !== path.resolve(gercekYol(dizin), path.relative(dizin, path.dirname(dosya)))) {
    throw new Reddedildi("geçen sürüm dosya yolu reddedildi");
  }
  return dosya;
}

/** `KONTROL.md` raporu yalnız metinden kaynaklanan maddelerle mi düştü (ilk tablodaki sonucu tam "HAYIR" olan maddeler). */
const METIN_MADDELERI = [/^Süre <= 59/u, /^Kanca kuralı:/u];
const SES_MADDELERI = [/^Ses yüksekliği/u];
const SES_KONTROL_HATASI = "ses yüksekliği hedefe getirilemedi (kurgu düzeltmesi sesi değiştirmez): ";

function dusenMaddeler(rapor: string): { madde: string; ayrinti: string }[] {
  const sonuc: { madde: string; ayrinti: string }[] = [];
  const satirlar = rapor.split("\n");
  if (satirlar.some((x) => x.length > SATIR_BAYT_AZAMI)) return [];
  const bas = satirlar.findIndex((x) => maddeSatiri(x)?.madde === "Madde");
  if (bas < 0) return [];
  for (const satir of satirlar.slice(bas + 1)) {
    if (satir.startsWith("## SENTEZ")) break; // SENTEZ tablosundaki "HAYIR (tablo)" maddeler değildir
    if (satir.trim() === "" || ayiracMi(satir)) continue;
    // Tablo ile SENTEZ başlığı arasında başka satır varsa rapor ayrıştırılamaz: kurgu düzeltme yolu (metne dönüş yok).
    const m = maddeSatiri(satir);
    if (m === null) return [];
    if (m.sonuc === "HAYIR") sonuc.push({ madde: m.madde, ayrinti: m.ayrinti });
  }
  return sonuc;
}

function ilkBitmeyen(kayit: IsKaydi): Adim | null {
  return ADIMLAR.find((a) => kayit.adimlar[a] !== "bitti") ?? null;
}

/**
 * İş akışı A: konu seçimi -> hazırlık (onay, topla, metin) -> metin onayı.
 * Ajan güvenilmezdir: her ajan çalışması bütünlük kapısından geçer, hiçbir dosya yazamaz.
 * Bu dosyada Motor'un kabul çağrısı yalnız "onay" adımındadır; o adım ancak kimliği doğrulanmış
 * "konu seç" isteğinin kuyruğa aldığı hazırlık koşusunda çalışır.
 */
export class IsAkisi {
  // Sıra meşgulken kapı sunucunun kendi yazımını da ihlal sayar (iş kökü korunur); bu yüzden HTTP'den gelen
  // değişiklik bellekte tutulur ve dosyaya işin kendisi başlayınca yazılır (KesifAkisi ile aynı düzen).
  private readonly bellek = new Map<string, IsKaydi>();
  /** Diske henüz yazılmamış (ya da yazımı başarısız olmuş) kayıtlar; bellekteki kayıt kazanır. */
  private readonly yazilamayan = new Set<string>();
  /** Koşunun son kaydına uygulanacak başlıklar; koşu sırasında diğer alanlar değişebilir. */
  private readonly bekleyenBasliklar = new Map<string, string>();
  /** Oyun adı -> motorun kuyruk dizini (konu seçiminde öğrenilir; sürdürmede motor çağrılmadan okunur). */
  private readonly kuyrukDizinleri = new Map<string, string>();
  private readonly bekleyenTaslaklar = new Map<string, string>();
  private readonly bekleyenMuzikDegisimleri = new Set<string>();
  private readonly cekimYenidenBellek = new Map<string, z.infer<typeof CekimYenidenSonuc>>();
  private readonly varyantBellek = new Map<string, VaryantKaydi[]>();
  private readonly yazilamayanMuzikSonuclari = new Map<string, z.infer<typeof MuzikDegisimSonuc>>();

  /** `isler/` kökünün gerçek yolu: başlangıçta bir kez çözülür; ajan çalıştıktan sonra yeniden çözülmez. */
  readonly #islerGercek: string;

  constructor(private readonly b: IsAkisiBagimliliklari, private readonly sureKoku = b.k) {
    this.#islerGercek = gercekYol(b.k.isler);
  }

  /** Güncel kayıt: bellekteki (henüz yazılmamış olabilir) ya da diskteki; yoksa null. */
  oku(ad: string, bekleyenleriYaz = true): IsKaydi | null {
    if (!adGecerli(ad)) throw new GecersizGirdi(`geçersiz iş adı: ${ad}`);
    if (isSiliniyor(this.b.k.isler, ad)) return null;
    if (bekleyenleriYaz) this.bosta();
    const kayit = this.bellek.get(ad) ?? isOku(this.b.k, ad);
    return kayit === null ? null : structuredClone(this.baslikEkle(ad, kayit));
  }

  /** Bilinen tüm iş adları: diskteki ve henüz yazılmamış bellektekiler (sıralı, tekrarsız). */
  listele(bekleyenleriYaz = true): string[] {
    if (bekleyenleriYaz) this.bosta();
    return [...new Set([...isListele(this.b.k), ...this.bellek.keys()])]
      .filter((ad) => !isSiliniyor(this.b.k.isler, ad)).sort();
  }

  /** Silme sırasından çağrılır; sıradaki yazımlar dizini geri getirmesin. */
  unut(ad: string): void {
    this.bellek.delete(ad);
    this.yazilamayan.delete(ad);
    this.bekleyenBasliklar.delete(ad);
    this.bekleyenTaslaklar.delete(ad);
    this.bekleyenMuzikDegisimleri.delete(ad);
    this.cekimYenidenBellek.delete(ad);
    this.varyantBellek.delete(ad);
    this.yazilamayanMuzikSonuclari.delete(ad);
    this.b.sira.iptal(YAZ_ONEKI + ad, true);
  }

  /** Taslağın içeriği ve tam baytlarının sha256'sı; metniOnayla bu kimliği geri ister. */
  taslakOku(ad: string): { cikti: MetinCiktisi; sha: string } | null {
    if (!adGecerli(ad)) throw new GecersizGirdi(`geçersiz iş adı: ${ad}`);
    const ham = taslakDosyasiOku(this.b.k, ad, "metin.json");
    if (ham === null) return null;
    return { cikti: MetinCiktisiSemasi.parse(JSON.parse(ham)), sha: createHash("sha256").update(Buffer.from(ham, "utf8")).digest("hex") };
  }

  /** Dondurulmuş onaylı metin (`onay/metin.txt`); sha kaydı yoksa ya da uyuşmazsa null. Hiçbir şeyi değiştirmez. */
  onayliMetinOku(ad: string, bekleyenleriYaz = true): string | null {
    const kayit = this.oku(ad, bekleyenleriYaz);
    if (kayit === null || kayit.onayli_metin_sha === null) return null;
    const yol = path.join(this.b.k.isler, ad, "onay", "metin.txt");
    try {
      if (!fs.lstatSync(yol).isFile()) return null;
      const bayt = fs.readFileSync(yol);
      return createHash("sha256").update(bayt).digest("hex") === kayit.onayli_metin_sha ? bayt.toString("utf8") : null;
    } catch {
      return null;
    }
  }

  yayinOner(ad: string, sabit_hashtag: string[]): void {
    this.kilitDenetle();
    this.yayinIcinBitmisIs(ad);
    const etiket = `yayin_oner:${ad}`;
    if (isKosusuVar(this.b.sira, ad)) throw new Cakisma("işte çalışan ya da sırada bekleyen koşu var", "kullanimda");

    void this.b.sira.ekle(etiket, async (sinyal) => {
      this.kilitDenetle();
      sinyal.throwIfAborted();
      const { kayit, paket } = this.yayinIcinBitmisIs(ad);
      const dizin = this.taslakIsDizini(ad);
      const metin = this.onayliMetinOku(ad, false);
      const { oyun, tur, baslik } = kayit;
      const mevcut = yayinPaketiOku(this.b.k, ad, paket);
      const taslak = yayinTaslagiOku(dizin);
      const secim = yayinSecimiOku(dizin) ?? taslak?.secim;
      const mevcut_paket = {
        basliklar: secim ? mevcut.basliklar : taslak?.basliklar ?? mevcut.basliklar,
        aciklama: secim?.aciklama ?? taslak?.aciklama ?? mevcut.aciklama,
        sabit_yorum: taslak?.sabit_yorum ?? mevcut.sabit_yorum,
        hashtag: secim?.hashtag ?? taslak?.hashtag ?? mevcut.hashtag,
      };
      try {
        if (metin === null) throw new Reddedildi("onaylı metin bulunamadı");
        const guncel_etiketler = await this.b.motor.guncelEtiketleriTara(`${oyun.kisa_ad} ${baslik}`, sinyal);
        const { cikti } = await this.ajanCalistir(ad, "yayin_oner", {
          oyun, tur, baslik, metin, mevcut_paket, guncel_etiketler, sabit_hashtag,
        }, YayinAjanCiktisi, null, sinyal);
        sinyal.throwIfAborted();
        this.kilitDenetle();
        const oyunAdi = adDeseni(oyun);
        for (const baslik of cikti.basliklar) {
          metinKontrol(baslik, "baslik", false, true);
          if (!oyunAdi.test(baslik)) throw new Reddedildi("yayın önerisinin başlığında oyun adı yok");
        }
        for (const aciklama of cikti.aciklamalar) metinKontrol(aciklama, "aciklama", true, true);
        const taranan = new Set(guncel_etiketler.map(({ etiket }) => etiket.toLowerCase()));
        const hashtag = cikti.hashtag.filter((h) => PaketHashtag.safeParse(h.etiket).success &&
          (h.kaynak === "konu" || taranan.has(h.etiket.toLowerCase())));
        for (const { neden } of hashtag) metinKontrol(neden, "hashtag nedeni", false, true);
        jsonYaz(path.join(dizin, YAYIN_VARYASYON_DOSYASI), { ...cikti, hashtag });
        this.olay(ad, "durum", "yayın önerileri hazır");
      } catch (h) {
        if (h instanceof KapiIhlali) {
          const sinif = ihlaliSinifla({ islerGercek: this.#islerGercek, isler: this.b.k.isler, ad, ihlal: h });
          if (sinif.disarida) this.b.butunluk.kilitle(`ajan başka işin ya da kök kayıtların dosyalarına dokundu (${ad})`);
          this.kurbanlariIsaretle(sinif.kurbanlar, ad);
          this.yaz(ad, { ...kayit, kurcalandi: true }, false, false);
        }
        if (!sinyal.aborted) this.olay(ad, "hata", "yayın önerileri oluşturulamadı");
      }
    }).catch(() => undefined);
  }

  private yayinIcinBitmisIs(ad: string) {
    const kayit = this.varOlan(ad, false);
    if (kayit.asama !== "bitti" || kayit.durum !== "bitti" || kayit.kurcalandi || !kayit.paket) {
      throw new Cakisma("iş henüz paketlenmedi", "is_bitmedi");
    }
    return { kayit, paket: muzikDegisimPaketYolu(this.b.k, ad, kayit.paket).paket };
  }

  taslakIste(ad: string): IsKaydi {
    this.kilitDenetle();
    const kayit = this.varOlan(ad, false);
    this.kurcalandiDenetle(kayit);
    const etiket = `taslak:${ad}`;
    if (this.bekleyenMuzikDegisimleri.has(ad) || (kayit.asama === "bitti" && isKosusuVar(this.b.sira, ad, etiket))) {
      throw new Cakisma("işte yan koşu var", "kullanimda");
    }
    if (kayit.asama === "bitti") this.yanKosuToparlamaKapisi(ad);
    const sha = kayit.cekimler_sha;
    if (sha === null) throw new Cakisma("çekim tablosu yok; önce kurgu", "tablo_yok");
    if (!cekimlerOku(this.b.k, ad, kayit).kaynaklar_var) throw new Cakisma(TASLAK_KAYNAK_YOK, "kaynak_yok");
    if (this.bekleyenTaslaklar.has(ad)) throw new Cakisma("taslak zaten hazırlanıyor", "kullanimda");

    this.bekleyenTaslaklar.set(ad, sha);
    void this.b.sira.ekle(etiket, (sinyal) => this.taslakKosusu(ad, sha, sinyal)).then(
      () => this.bekleyenTaslaklar.delete(ad),
      (h: unknown) => {
        this.bekleyenTaslaklar.delete(ad);
        if (!(h instanceof Cakisma)) console.warn(`taslak koşusu tamamlanamadı: ${h instanceof Error ? h.name : typeof h}`);
      },
    );
    return kayit;
  }

  taslakDurumu(ad: string): TaslakDurumu {
    const kayit = this.varOlan(ad, false);
    const bos: TaslakDurumu = { durum: "yok", cekimler_sha: null, uretim: null, sure_ms: null, genislik: null, yukseklik: null };
    const bekleyenSha = this.bekleyenTaslaklar.get(ad);
    if (bekleyenSha !== undefined) return { ...bos, durum: "hazirlaniyor", cekimler_sha: bekleyenSha };

    const sonuc = this.taslakSonucuOku(ad);
    if (sonuc === null) return bos;
    const { hata, muzik_sha, ...bilgi } = sonuc;
    if (bilgi.cekimler_sha !== kayit.cekimler_sha ||
        (muzik_sha === undefined ? kayit.muzik_secim !== undefined : muzik_sha !== muzikIsaretiSha(this.b.k, ad))) {
      return { ...bilgi, durum: "eski" };
    }
    if (bilgi.durum === "hata") return { ...bilgi, hata };
    return { ...bilgi, durum: this.taslakVideoYolu(ad, kayit) === null ? "yok" : "hazir" };
  }

  private taslakIsDizini(ad: string): string {
    const dizin = isYolu(this.b.k, ad);
    if (gercekYol(dizin) !== path.join(this.#islerGercek, ad)) throw new Reddedildi("taslak iş dizini reddedildi");
    return dizin;
  }

  private taslakSonucuOku(ad: string): z.infer<typeof TaslakSonucSemasi> | null {
    try {
      const ara = path.join(this.taslakIsDizini(ad), "ara");
      taslakDizininiDenetle(ara);
      const ham = duzDosyaOku(path.join(ara, "taslak.json"), undefined, 4096);
      if (ham.tur !== "dosya" || ham.kesik) return null;
      return TaslakSonucSemasi.parse(JSON.parse(ham.bytes.toString("utf8")));
    } catch {
      return null;
    }
  }

  private taslakVideoYolu(ad: string, kayit: IsKaydi): string | null {
    try {
      const { yol } = medyaYolu(this.b.k, ad, kayit, "taslak");
      const bilgi = fs.lstatSync(yol);
      return bilgi.isFile() && bilgi.nlink === 1 ? yol : null;
    } catch {
      return null;
    }
  }

  private async taslakKosusu(ad: string, sha: string, sinyal: AbortSignal): Promise<void> {
    if (sinyal.aborted) return;
    const baslangic = performance.now();
    let hata: string | null = null;
    let genislik: number | null = null;
    let yukseklik: number | null = null;
    let muzikSha: string | null | undefined;
    try {
      this.kilitDenetle();
      const kayit = this.varOlan(ad);
      this.kurcalandiDenetle(kayit);
      const dizin = this.taslakIsDizini(ad);
      if (kayit.cekimler_sha !== sha) throw new Cakisma("tablo değişti");
      cekimleriDogrula(this.b.k, ad, sha);
      if (!cekimlerOku(this.b.k, ad, kayit).kaynaklar_var) throw new Cakisma(TASLAK_KAYNAK_YOK);
      for (const alt of ["cikti", "ara", "ara/cekim"]) taslakDizininiDenetle(path.join(dizin, alt));
      muzikSha = muzikIsaretiSha(this.b.k, ad) ?? (kayit.muzik_secim === undefined ? undefined : null);
      await this.b.motor.taslak(ad, sinyal);
      if (sinyal.aborted) return;
      const video = this.taslakVideoYolu(ad, kayit);
      if (video !== null) {
        try {
          const boyut = (this.b.boyutOlcer ?? ffprobeBoyut)(video);
          genislik = boyut.w;
          yukseklik = boyut.h;
        } catch {
          genislik = yukseklik = null;
        }
      }
    } catch (h) {
      if (sinyal.aborted || (h instanceof Error && h.name === "AbortError")) return;
      hata = h instanceof KapiIhlali ? "tablo değişti" : h instanceof Error ? kisalt(h.message) : "taslak üretilemedi";
    }

    const ara = path.join(this.taslakIsDizini(ad), "ara");
    taslakDizininiDenetle(ara);
    fs.mkdirSync(ara, { recursive: true });
    const yol = path.join(ara, "taslak.json");
    const gecici = `${yol}.${randomUUID()}.tmp`;
    const sonuc = { durum: hata === null ? "hazir" : "hata", cekimler_sha: sha, uretim: this.simdi(),
      sure_ms: Math.round(performance.now() - baslangic), genislik, yukseklik, hata,
      ...(muzikSha === undefined ? {} : { muzik_sha: muzikSha }) };
    try {
      fs.writeFileSync(gecici, JSON.stringify(sonuc) + "\n", { flag: "wx" });
      fs.renameSync(gecici, yol);
    } finally {
      fs.rmSync(gecici, { force: true });
    }
  }

  async konuSec(kesifKimligi: string, aday: string, ek = false): Promise<IsKaydi> {
    this.kilitDenetle();
    this.bosta();
    const kesif = this.b.kesifOku(kesifKimligi);
    if (kesif === null) throw new Bulunamadi(`keşif bulunamadı: ${kesifKimligi}`);
    const kart = kesif.konular.find((c) => c.aday === aday);
    if (kart === undefined) throw new Bulunamadi(`konu bulunamadı: ${aday}`);
    const ekIsler = ek === true
      ? this.adayIsleri(aday).filter((i) => i.kayit?.kurcalandi !== true && !isSiliniyor(this.b.k.isler, i.ad))
      : [];
    if (ekIsler.length === 0 && kesif.durum !== "konu_bekliyor") throw new Cakisma("keşif konu seçimi beklemiyor");
    if (!kart.tiklanabilir) throw new Reddedildi(kart.neden_tiklanamaz ?? "bu konu seçilemez");
    if (kesif.oyun === null) throw new Cakisma("keşif kaydında oyun yok");
    if (kesif.secilen_tur === null || kesif.secilen_tur === "") throw new Reddedildi("keşif kaydında tür yok");
    const oyun = kesif.oyun;
    const tur = kesif.secilen_tur;

    const rez = "aday:" + aday;
    if (!this.b.rezervasyon.al(rez)) throw new Cakisma("bu konu için iş zaten başlatılıyor");
    try {
      const ekIs = ekIsler.length > 0 ? this.ekIsSec(ekIsler) : null;
      let ad: string;
      let kardes: IsKaydi["kardes"] = ekIs?.kardes;
      if (ekIs !== null) {
        this.diskDenetle();
        ad = ekIs.ad;
      } else {
        // Kurcalanmış işler yeniden kullanılmaz; hepsi onayı tamamlamadan durmuşsa ilk iş yeniden başlar.
        const guvenilir = this.adayIsleri(aday).filter((i) => i.kayit?.kurcalandi !== true);
        const durabilir = (i: AdayIsi): boolean =>
          i.kayit !== null && i.kayit.adimlar.onay !== "bitti" && (i.kayit.durum === "hata" || i.kayit.durum === "durduruldu" || i.kayit.durum === "yarida");
        if (!guvenilir.every(durabilir)) throw new Cakisma("bu konu için iş zaten var");
        this.diskDenetle();

        const { oyun_slug: oyunSlug } = await this.b.motor.kimlik(oyun.kisa_ad, kart.baslik);
        const { kuyruk_dizini: kuyrukDizini } = await this.b.motor.kimlik(oyun.ad);
        this.kuyrukDizinleri.set(oyun.ad, kuyrukDizini);
        const degisecek = guvenilir[0];
        // Ad seçimi ile bellek kaydı arasında await yok (iki iş aynı adı alamaz).
        if (degisecek !== undefined && this.durmusMu(degisecek.ad)) {
          ad = degisecek.ad;
          kardes = degisecek.kayit?.kardes;
        } else {
          const konuSlug = aday.includes("--") ? aday.slice(aday.indexOf("--") + 2) : aday;
          ad = this.adSec(oyunSlug, konuSlug);
        }
      }
      const simdi = this.simdi();
      const adimlar = Object.fromEntries(ADIMLAR.map((a) => [a, "bekliyor"])) as IsKaydi["adimlar"];
      const kayit: IsKaydi = {
        aday,
        ...(kardes === undefined ? {} : { kardes }),
        oyun,
        tur,
        baslik: kart.baslik,
        kart_videolari: kart.videolar.map((v) => v.id),
        kesif: kesifKimligi,
        asama: "hazirlik",
        durum: "sirada",
        adimlar,
        onayli_metin_sha: null,
        cekimler_sha: null,
        metin_uyarilari: [],
        metin_uyarilari_sha: null,
        geri_donus_nedeni: null,
        kare_uyarilari: [],
        oturum: null,
        kurgu_oturum: null,
        kontrol_turu: 0,
        hata: null,
        adim_sureleri: [],
        olusturma: simdi,
        guncelleme: simdi,
        paket: null,
        kurcalandi: false,
      };
      const yazimOnce = this.b.onKosu === undefined || this.b.sira.calisan() === null;
      this.girisYaz(ad, kayit, yazimOnce);
      const ilk = ekIs?.ilk;
      if (ilk?.kayit && ilk.kayit.kardes === undefined) {
        this.girisYaz(ilk.ad, { ...ilk.kayit, kardes: { grup: ilk.ad, sira: 1 } });
      }
      this.kuyrugaAl(ad, "hazirlik", (sinyal, takip) => this.hazirlikKosusu(ad, sinyal, takip));
      if (!yazimOnce) this.yazimiSirala(ad);
      return structuredClone(kayit);
    } finally {
      // Kayıt belleğe girdi ise "bu aday için iş var" denetimi devralır; başarısızsa tekrar denenebilir.
      this.b.rezervasyon.birak(rez);
    }
  }

  metniDuzelt(ad: string, not: string): IsKaydi {
    const duzgun = not.trim();
    if (duzgun === "" || duzgun.length > AZAMI_NOT) throw new GecersizGirdi(`not 1-${AZAMI_NOT} karakter olmalı`);
    this.kilitDenetle();
    this.bosta();
    const kayit = this.varOlan(ad);
    this.kurcalandiDenetle(kayit);
    if (kayit.asama !== "metin_onayi") throw new Cakisma("iş metin onayı aşamasında değil");
    if (kayit.durum !== "bekliyor") throw new Cakisma("iş şu an metin düzeltmeye uygun değil");
    const yeni: IsKaydi = { ...kayit, durum: "sirada" };
    this.girisYaz(ad, yeni);
    this.kuyrugaAl(ad, "yan", (sinyal, takip) => this.duzeltKosusu(ad, duzgun, sinyal, takip));
    return structuredClone(yeni);
  }

  /**
   * Metin onayı İSTEĞİNİ kabul eder ve kabul anındaki kayıtla (durum `sirada`) hemen döner; karar (uyarı döndü ya da
   * donduruldu ve üretim sıraya girdi) olay akışında ve `oku` ile görülür. Doğrulama, rezervasyon ve taslak sha denetimi
   * kuyruğa girmeden önce yapılır; hata bunlardan gelirse fırlatılır.
   */
  async metniOnayla(ad: string, metin: string, uyarilariKabul: boolean, taslakSha: string): Promise<IsKaydi> {
    this.kilitDenetle();
    this.bosta();
    const duzgun = normalles(metin);
    if (duzgun === "" || duzgun.length > AZAMI_METIN) throw new GecersizGirdi(`metin 1-${AZAMI_METIN} karakter olmalı`);
    if (gizliKarakterVar(duzgun)) throw new GecersizGirdi("metin denetim ya da görünmez biçim karakteri içeremez");
    const kayit = this.varOlan(ad);
    this.kurcalandiDenetle(kayit);
    if (kayit.asama !== "metin_onayi" || kayit.durum !== "bekliyor") throw new Cakisma("iş metin onayı beklemiyor");
    // İnsanın gördüğü taslak ile şu anki taslak aynı olmalı.
    if (this.taslakOku(ad)?.sha !== taslakSha) throw new Cakisma("taslak değişti; yeniden oku");
    // Kanca ve süre kuralları (kontrol.py ile aynı): ücretli ses/render'dan ÖNCE, hiçbir şey yazılmadan.
    const sorun = metinSorunu(duzgun, this.kontrolOyunu(ad, kayit), kelimeAzamiOku(this.b.k.depo));
    if (sorun !== null) throw new Reddedildi(sorun);
    // Üretim girişi: ücretli seslendirme ve render için yer yoksa hiçbir şey yazılmadan reddedilir.
    this.diskDenetle();
    const rez = "onay:" + ad;
    if (!this.b.rezervasyon.al(rez)) throw new Cakisma("bu iş için metin onayı zaten sürüyor");
    try {
      this.girisYaz(ad, { ...kayit, durum: "sirada" });
      // Dönen söz hiçbir zaman reddedilmez; rezervasyon koşu bitince (ya da hiç çalışmadan düşünce) bırakılır.
      void this.kuyrugaAl(
        ad,
        "yan",
        (sinyal, takip) => this.onayKosusu(ad, duzgun, uyarilariKabul, taslakSha, sinyal, takip),
        () => this.b.rezervasyon.birak(rez),
      );
      return structuredClone(this.varOlan(ad));
    } catch (h) {
      this.b.rezervasyon.birak(rez);
      throw h;
    }
  }

  durdur(ad: string): IsKaydi & { uyari?: string } {
    const { sira } = this.b;
    const etiket = this.etiket(ad);
    const onKosu = sira.onKosuDurumu(etiket);
    if (onKosu === "calisiyor") throw new Cakisma("iş ön koşuda çalışıyor", "calisiyor");
    if (onKosu === "sirada") throw new Cakisma("iş ön koşudan sonra sırada", "sirada");
    const kayit = this.varOlan(ad, false);
    // Depolanan kayıt döner (tahmin değil): iptalin sonucunu koşunun kendisi yazar.
    if (sira.iptal(etiket)) return structuredClone(this.bellek.get(ad) ?? kayit);
    let iptal = false;
    for (const tur of ["taslak", "muzik-degisim", "cekim-yeniden", "yayin_oner"]) {
      if (sira.iptal(`${tur}:${ad}`)) iptal = true;
    }
    const varyantOneki = `varyant:${ad}:`;
    for (const etiket of sira.bekleyenler()) {
      if (etiket.startsWith(varyantOneki) && sira.iptal(etiket, true)) iptal = true;
    }
    if (sira.calisan()?.startsWith(varyantOneki)) {
      const uyari = "çalışan varyant durdurulmadı; ücretli seslendirme başlamış olabilir";
      if (!iptal) throw new Cakisma(uyari, "varyant_calisiyor");
      return { ...kayit, uyari };
    }
    if (!iptal) throw new Cakisma("durdurulacak çalışan ya da bekleyen bir iş yok");
    return kayit;
  }

  private stilAyarKaydi(ad: string): IsKaydi {
    this.kilitDenetle();
    const kayit = this.varOlan(ad);
    if (kayit.asama === "bitti" || kayit.adimlar.kurgu === "bitti") throw new Cakisma("çekim tablosu dondurulmuş", "is_bitti");
    this.kurcalandiDenetle(kayit);
    return kayit;
  }

  async stilAyarla(ad: string, stil: string | null, sfx?: IsKaydi["sfx_secim"]): Promise<IsKaydi> {
    let kayit = this.stilAyarKaydi(ad);
    stilKimliginiDogrula(this.b.k.depo, stil);
    if (sfx?.kimlik != null) {
      await sfxKimliginiDogrula(this.b.motor, sfx.kimlik);
      kayit = this.stilAyarKaydi(ad);
    }
    const marka = this.b.marka?.();
    const adimlar = sfx !== undefined && etkinSfx(sfx, marka).kimlik !== etkinSfx(kayit.sfx_secim, marka).kimlik
      ? { ...kayit.adimlar, muzik: "bekliyor" as const }
      : kayit.adimlar;
    this.girisYaz(ad, { ...kayit, stil, adimlar, ...(sfx === undefined ? {} : { sfx_secim: sfx }) });
    return this.varOlan(ad);
  }

  basligiAyarla(ad: string, baslik: string): { ad: string; baslik: string } {
    this.kilitDenetle();
    this.varOlan(ad, false);
    const dizin = isYolu(this.b.k, ad);
    const st = fs.lstatSync(dizin, { throwIfNoEntry: false });
    if (st !== undefined && (!st.isDirectory() || gercekYol(dizin) !== path.join(this.#islerGercek, ad))) {
      throw new AltyapiHatasi("iş dizini beklenen yerde değil");
    }
    this.bekleyenBasliklar.set(ad, baslik);
    this.yazimiSirala(ad);
    return { ad, baslik };
  }

  private muzikAyarKaydi(ad: string): IsKaydi {
    this.kilitDenetle();
    const kayit = this.varOlan(ad);
    this.kurcalandiDenetle(kayit);
    if (kayit.gecen_surum != null || kayit.bakis_turu === "geri_aliniyor") {
      throw new Cakisma("önceki sürüm geri konurken müzik değiştirilemez; iş bitince değiştir");
    }
    if (kayit.asama === "bitti" && kayit.paket) {
      this.yanKosuBosMu(ad);
      this.yanKosuToparlamaKapisi(ad);
      this.muzikDegisimKapisi(ad, kayit);
      muzikDegisimPaketYolu(this.b.k, ad, kayit.paket);
    } else if (kayit.asama === "bitti" || kayit.adimlar.kur === "bitti") {
      throw new Cakisma("iş render edilmiş", "is_bitti");
    }
    return kayit;
  }

  async muzikAyarla(ad: string, secim: NonNullable<IsKaydi["muzik_secim"]>): Promise<IsKaydi> {
    let kayit = this.muzikAyarKaydi(ad);
    if (secim.kimlik !== null) {
      const { ogeler } = await this.b.motor.muzikListe();
      kayit = this.muzikAyarKaydi(ad);
      if (!ogeler.some((o) => o.kimlik === secim.kimlik && o.tur === "muzik")) throw new Reddedildi("seçilebilir müzik bulunamadı");
    }
    if (kayit.asama === "bitti") {
      this.bekleyenMuzikDegisimleri.add(ad);
      let basladi = false;
      void this.b.sira.ekle(`muzik-degisim:${ad}`, async (sinyal) => {
        basladi = true;
        try {
          await this.muzikDegisimKosusu(ad, secim, sinyal);
        } finally {
          this.bekleyenMuzikDegisimleri.delete(ad);
        }
      }).catch((h: unknown) => {
        if (!basladi) this.bekleyenMuzikDegisimleri.delete(ad);
        if (!(h instanceof Cakisma)) console.warn(`müzik değişimi durumu yazılamadı: ${h instanceof Error ? h.name : typeof h}`);
      });
      return kayit;
    }
    const muzik = kayit.adimlar.muzik;
    // Önceki seçimle çalışan render tamamlanmış sayılmaz. Sıra döndüğünde yeni müzik ve tablo kullanılır.
    if (kayit.adimlar.kur !== "bekliyor") kayit = sifirla(kayit, ["kur"]);
    this.girisYaz(ad, { ...kayit, muzik_secim: secim, adimlar: { ...kayit.adimlar, muzik: "bekliyor" } });
    if (muzik === "bitti") {
      void this.kuyrugaAl(ad, "yan", async (sinyal, takip) => {
        const guncel = this.varOlan(ad);
        if (guncel.asama === "uretim" && guncel.adimlar.muzik === "bekliyor" && guncel.adimlar.zaman === "bitti") {
          await this.muzikKos(ad, sinyal, takip, true);
        }
      }, undefined, true);
    }
    return this.varOlan(ad);
  }

  muzikDegisimDurumu(ad: string): MuzikDegisimDurumu {
    this.varOlan(ad, false);
    const eskiyecek_varyant = this.eskiyecekVaryantSayisi(ad);
    if (this.bekleyenMuzikDegisimleri.has(ad)) {
      return { durum: this.b.sira.calisan() === `muzik-degisim:${ad}` ? "calisiyor" : "sirada", hata: null,
        muzik: muzikBilgisiOku(this.b.k, ad), eskiyecek_varyant };
    }
    const yazilamayan = this.yazilamayanMuzikSonuclari.get(ad);
    if (yazilamayan !== undefined) return { ...yazilamayan, eskiyecek_varyant };
    try {
      const ara = path.join(this.taslakIsDizini(ad), "ara");
      taslakDizininiDenetle(ara);
      const dosya = duzDosyaOku(path.join(ara, "muzik-degisim.json"), undefined, 4096);
      if (dosya.tur === "dosya" && !dosya.kesik) {
        return { ...MuzikDegisimSonuc.parse(JSON.parse(dosya.bytes.toString("utf8"))), eskiyecek_varyant };
      }
    } catch {
      /* okunamayan durum dosyası için varsayılan */
    }
    return { durum: "yok", hata: null, muzik: null, eskiyecek_varyant };
  }

  private muzikDegisimKapisi(ad: string, kayit: IsKaydi) {
    this.kilitDenetle();
    this.kurcalandiDenetle(kayit);
    const dizin = this.taslakIsDizini(ad);
    const tablo = donmusTabloOku(this.b.k, ad, kayit);
    const video = `cikti/${ad}.mp4`;
    if (tablo?.ayar.cikti !== video || fs.lstatSync(path.join(dizin, "kanca"), { throwIfNoEntry: false }) !== undefined) {
      throw new Reddedildi("iş kurcalandı; çekim tablosu, video yolu ya da kanca reddedildi");
    }
    let metin: string | null = null;
    if (kayit.onayli_metin_sha !== null) {
      taslakDizininiDenetle(path.join(dizin, "onay"));
      for (const alt of ["onay/metin.txt", "metin.txt"]) {
        const dosya = duzDosyaOku(path.join(dizin, alt), undefined, 64 * 1024);
        if (dosya.tur !== "dosya" || dosya.kesik || createHash("sha256").update(dosya.bytes).digest("hex") !== kayit.onayli_metin_sha) {
          throw new Reddedildi("iş kurcalandı; onaylı metin değişmiş");
        }
        metin = dosya.bytes.toString("utf8");
      }
    }
    return { tablo, video, metin };
  }

  private muzikToparlamaKapisi(ad: string): void {
    if (muzikDegisimiBekliyor(this.b.k, ad)) throw new Cakisma("müzik değişimi geri yükleme bekliyor", "muzik_geri_yukleme");
  }

  private yanKosuToparlamaKapisi(ad: string): void {
    this.muzikToparlamaKapisi(ad);
    if (cekimYenidenBekliyor(this.b.k, ad)) throw new Cakisma("çekim yenileme geri yükleme bekliyor", "cekim_geri_yukleme");
  }

  private async muzikDegisimKosusu(ad: string, secim: NonNullable<IsKaydi["muzik_secim"]>, sinyal: AbortSignal): Promise<void> {
    const { k, motor } = this.b;
    const kayit = this.varOlan(ad, false);
    let islem: MuzikDegisimi | undefined;
    let temizlenebilir = false;
    let hata: string | null = null;
    try {
      sinyal.throwIfAborted();
      this.yanKosuToparlamaKapisi(ad);
      this.muzikDegisimKapisi(ad, kayit);
      if (kayit.asama !== "bitti" || !kayit.paket) throw new Cakisma("işin bitmiş paketi yok", "is_bitti");
      const { paket, tarih } = muzikDegisimPaketYolu(k, ad, kayit.paket);
      islem = MuzikDegisimi.baslat(k, ad, kayit);
      this.olay(ad, "motor", "müzik değişimi başladı");
      await motor.muzikSec(ad, secim.kimlik, sinyal);
      sinyal.throwIfAborted();
      this.muzikDegisimKapisi(ad, kayit);
      islem.asamayiYaz("muzik_secildi");
      let guncel = kayit;
      if (secim.db !== undefined || secim.ofset !== undefined) {
        const { degisiklik } = cekimMuziginiHazirla(k, ad, { ...kayit, muzik_secim: secim }, this.b.sureOlcer, true);
        if (degisiklik !== null) {
          degisiklik.yaz();
          guncel = this.yaz(ad, { ...kayit, cekimler_sha: degisiklik.sha }, true, false);
        }
      }
      islem.asamayiYaz("tablo_hazir");
      await motor.sesYeniden(ad, sinyal);
      sinyal.throwIfAborted();
      this.muzikDegisimKapisi(ad, guncel);
      islem.asamayiYaz("ses_yenilendi");
      const kontrol = await motor.kontrol(ad, sinyal);
      if (!kontrol.gecti || kontrol.rapor.trim() === "") throw new Reddedildi("müzik değişimi kontrolü geçmedi");
      sinyal.throwIfAborted();
      this.muzikDegisimKapisi(ad, guncel);
      islem.asamayiYaz("kontrol_gecti");

      const kosu = islem;
      fs.mkdirSync(kosu.paketAra);
      const yeniPaket = await motor.paket(ad, sinyal, kosu.paketAra, tarih);
      sinyal.throwIfAborted();
      this.muzikDegisimKapisi(ad, guncel);
      const dizin = this.taslakIsDizini(ad);
      const yayinSecimi = yayinSecimiOku(dizin);
      if (yayinSecimi) yayinMetniniGuncelle(k, ad, { ...guncel, muzik_secim: secim }, yeniPaket, yayinSecimi);
      kosu.asamayiYaz("paket_hazir", yeniPaket);
      paketiDegistir(paket, kosu.paketAra, yeniPaket, ad, () => {
        this.yaz(ad, { ...guncel, paket, muzik_secim: secim }, true, false);
        varyantlariEskit(this.taslakIsDizini(ad));
        kosu.asamayiYaz("kayit_yazildi");
      }, (asama) => kosu.asamayiYaz(asama));
      muzikDegisimSonucuYaz(k, ad, muzikDegisimSonucu(k, ad, null));
      kosu.tamamla();
      this.varyantBellek.delete(ad);
      this.yazilamayanMuzikSonuclari.delete(ad);
      temizlenebilir = true;
    } catch (h) {
      hata = h instanceof Error ? kisalt(h.message) : "müzik değişimi başarısız";
      try {
        if (islem) {
          this.taslakIsDizini(ad);
          islem.geriAl();
        }
        temizlenebilir = true;
      } catch (geriAlma) {
        hata = kisalt(`geri yükleme başarısız: ${geriAlma instanceof Error ? geriAlma.message : "müzik değişimi"}`);
      }
      const sonuc = muzikDegisimSonucu(k, ad, hata);
      try {
        muzikDegisimSonucuYaz(k, ad, sonuc);
        this.yazilamayanMuzikSonuclari.delete(ad);
      } catch {
        temizlenebilir = false;
        this.yazilamayanMuzikSonuclari.set(ad, sonuc);
        console.warn("müzik değişimi durumu diske yazılamadı");
      }
    } finally {
      if (temizlenebilir) islem?.temizle();
      this.bellekTemizle(ad);
    }
    this.olay(ad, hata === null ? "motor" : "hata", hata ?? "müzik değişimi tamamlandı");
  }

  private yanKosuBosMu(ad: string): void {
    if (this.bekleyenMuzikDegisimleri.has(ad) || this.bekleyenTaslaklar.has(ad) || isKosusuVar(this.b.sira, ad)) {
      throw new Cakisma("işte çalışan ya da sırada bekleyen koşu var", "kullanimda");
    }
  }

  private yanKosuDosyasi(ad: string, dosya: string): string {
    const dizin = this.taslakIsDizini(ad);
    taslakDizininiDenetle(dizin);
    const ara = path.join(dizin, "ara");
    taslakDizininiDenetle(ara);
    return path.join(ara, dosya);
  }

  private bitmisIsKapisi(ad: string, kayit: IsKaydi) {
    this.kilitDenetle();
    this.kurcalandiDenetle(kayit);
    if (kayit.asama !== "bitti" || kayit.durum !== "bitti" || !kayit.paket) throw new Cakisma("iş henüz paketlenmedi", "is_bitmedi");
    const { tablo, video, metin } = this.muzikDegisimKapisi(ad, kayit);
    if (metin === null) throw new Reddedildi("onaylı metin kaydı yok");
    taslakDizininiDenetle(tablo.dizin);
    this.muzikToparlamaKapisi(ad);
    const paket = muzikDegisimPaketYolu(this.b.k, ad, kayit.paket);
    return { ...tablo, ...paket, video, metin };
  }

  private kaynakKapisi(tablo: NonNullable<ReturnType<typeof donmusTabloOku>>): void {
    taslakDizininiDenetle(path.join(tablo.dizin, "kaynak"));
    const dosya = jsonOku(path.join(tablo.dizin, "kaynaklar.json"), CEKIMLER_AZAMI);
    if (!isDeepStrictEqual(dosya, tablo.kaynaklar)) throw new Reddedildi("iş kurcalandı; kaynaklar değişmiş");
    const kaynakKoku = path.join(tablo.dizin, "kaynak");
    for (const kaynak of Object.values(tablo.kaynaklar)) {
      const alt = z.object({ dosya: z.string() }).safeParse(kaynak);
      if (!alt.success) throw new Reddedildi("kaynak yolu reddedildi");
      const yol = path.resolve(tablo.dizin, alt.data.dosya);
      if (!icinde(yol, kaynakKoku) || !icinde(gercekYol(yol), gercekYol(kaynakKoku))) throw new Reddedildi("kaynak yolu reddedildi");
    }
    if (!tabloKaynaklariVar(tablo)) {
      throw new Cakisma("kaynak videolar silinmiş", "kaynak_yok");
    }
  }

  cekimYenidenDurumu(ad: string): CekimYenidenDurumu {
    this.varOlan(ad, false);
    const eskiyecek_varyant = this.eskiyecekVaryantSayisi(ad);
    const bellek = this.cekimYenidenBellek.get(ad);
    if (bellek) return { ...bellek, eskiyecek_varyant };
    try {
      const sonuc = CekimYenidenSonuc.safeParse(jsonOku(this.yanKosuDosyasi(ad, CEKIM_YENIDEN_DOSYASI), 4096));
      if (sonuc.success) return { ...sonuc.data, eskiyecek_varyant };
    } catch {
      /* okunamayan durum gösterilmez */
    }
    return { durum: "yok", sira: null, hata: null, eskiyecek_varyant };
  }

  cekimYeniden(ad: string, sira: number, not: string): IsKaydi {
    this.kilitDenetle();
    if (not.length > AZAMI_NOT || gizliKarakterVar(not) || not.includes("\n")) throw new GecersizGirdi("not en çok 500 karakter olmalı ve gizli karakter içermemeli");
    const kayit = this.varOlan(ad, false);
    const tablo = this.bitmisIsKapisi(ad, kayit);
    if (!Number.isSafeInteger(sira) || sira < 0 || sira >= tablo.cekimler.length) throw new GecersizGirdi("çekim sırası geçersiz");
    this.yanKosuBosMu(ad);
    this.yanKosuToparlamaKapisi(ad);
    this.kaynakKapisi(tablo);
    this.cekimYenidenBellek.set(ad, { durum: "sirada", sira, hata: null });
    void this.b.sira.ekle(`cekim-yeniden:${ad}`, (sinyal) => this.cekimYenidenKosusu(ad, sira, not, sinyal)).catch(() => {
      this.cekimYenidenBellek.set(ad, { durum: "hata", sira, hata: "çekim koşusu tamamlanamadı" });
    });
    return kayit;
  }

  private async cekimYenidenKosusu(ad: string, sira: number, not: string, sinyal: AbortSignal): Promise<void> {
    const { k, motor } = this.b;
    const kayit = this.varOlan(ad, false);
    const dizin = this.taslakIsDizini(ad);
    let islem: CekimYenilemesi | undefined;
    let geriAlindi = false;
    let hata: string | null = null;
    this.cekimYenidenBellek.set(ad, { durum: "calisiyor", sira, hata: null });
    const altDizinler = ["ara", "ara/cekim", "taslak", "ses", "zaman", "cikti", "kontrol"];
    try {
      sinyal.throwIfAborted();
      this.yanKosuToparlamaKapisi(ad);
      const tablo = this.bitmisIsKapisi(ad, kayit);
      this.kaynakKapisi(tablo);
      for (const alt of altDizinler) taslakDizininiDenetle(path.join(dizin, alt));
      const { video } = tablo;
      for (const alt of [video, "paket.json", "ses/anlatim.wav", "ses/muzik.wav", ZAMAN_DOSYASI]) {
        const bilgi = fs.lstatSync(path.join(dizin, alt), { throwIfNoEntry: false });
        if (!bilgi?.isFile() || bilgi.nlink !== 1) throw new Reddedildi(`${alt} dosyası reddedildi`);
      }
      const onceki = tablo.cekimler[sira];
      if (!onceki) throw new GecersizGirdi("çekim sırası geçersiz");

      islem = CekimYenilemesi.baslat(k, ad, kayit, sira);
      taslakYaz(k, ad, "kurgu.json", JSON.stringify({ ayar: tablo.ayar, cekimler: tablo.cekimler }, null, 1) + "\n");

      const kalip = this.kalipTalimatlari(kalipKataloguOku(k.depo), kayit.kalip);
      const girdi = { oyun: kayit.oyun, metin: tablo.metin, kaynaklar: this.olculuKaynaklar(ad), rapor: null, red: null, bakis: null,
        yeniden: { sira, not, cekim: onceki }, ...(kalip ? { kalip } : {}) };
      const { kurgu, metin_degismeli } = await this.kurguOturumluCalistir(ad, "kurgu_duzelt", girdi, KurguCiktisiSemasi, null, sinyal,
        { adim: null, asama: "çekim yeniden üretimi", durumKoru: true }, false, false);
      const yeniCekimler = kurgu.cekimler;
      if (metin_degismeli !== null || !Array.isArray(yeniCekimler) || yeniCekimler.length !== tablo.cekimler.length ||
          !isDeepStrictEqual(kurgu.ayar, tablo.ayar) || !yeniCekimler.every((c, i) => i === sira
            ? c?.bas === onceki.bas && c?.son === onceki.son
            : isDeepStrictEqual(c, tablo.cekimler[i]))) {
        throw new Reddedildi(`ajan yalnız çekim ${sira}'yi değiştirmeli`);
      }
      this.kaynakKapisi(this.bitmisIsKapisi(ad, kayit));
      const sureOlc = (yol: string) => {
        const sure = (this.b.sureOlcer ?? ffprobeSure)(yol);
        if (yol === path.join(dizin, "ses/anlatim.wav") && (sure !== tablo.ayar.sure || sure !== tablo.cekimler.at(-1)?.son)) {
          throw new Reddedildi("anlatım süresi çekim tablosundan farklı");
        }
        return sure;
      };
      const cekimler_sha = cekimleriKur(k, ad, kayit, kurgu, sureOlc, this.b.boyutOlcer, undefined, undefined, { donmus: tablo });
      const dondurulan = donmusTabloOku(k, ad, { cekimler_sha });
      if (!dondurulan || !isDeepStrictEqual(dondurulan.ayar, tablo.ayar) ||
          !dondurulan.cekimler.every((c, i) => i === sira || isDeepStrictEqual(c, tablo.cekimler[i]))) {
        throw new Reddedildi(`yalnız çekim ${sira} yeniden dondurulabilir`);
      }
      taslakYaz(k, ad, "kurgu.json", JSON.stringify({ ayar: dondurulan.ayar, cekimler: dondurulan.cekimler }, null, 1) + "\n");
      const guncel = this.yaz(ad, { ...kayit, cekimler_sha }, true, false);
      this.bitmisIsKapisi(ad, guncel);
      await motor.kur(ad, sinyal);
      sinyal.throwIfAborted();
      this.bitmisIsKapisi(ad, guncel);
      const kontrol = await motor.kontrol(ad, sinyal);
      if (!kontrol.gecti || kontrol.rapor.trim() === "") throw new Reddedildi("çekim yenileme kontrolü geçmedi");
      sinyal.throwIfAborted();
      this.bitmisIsKapisi(ad, guncel);
      fs.mkdirSync(islem.paketAra);
      const yeniPaket = await motor.paket(ad, sinyal, islem.paketAra, tablo.tarih);
      sinyal.throwIfAborted();
      this.bitmisIsKapisi(ad, guncel);
      const yayinSecimi = yayinSecimiOku(dizin);
      if (yayinSecimi) yayinMetniniGuncelle(k, ad, guncel, yeniPaket, yayinSecimi);
      const degisti = cekimler_sha !== tablo.sha;
      paketiDegistir(tablo.paket, islem.paketAra, yeniPaket, ad, () => {
        this.yaz(ad, { ...guncel, paket: tablo.paket }, true, false);
        if (degisti) varyantlariEskit(dizin);
      }, undefined, !degisti);
      cekimYenidenSonucuYaz(k, ad, { durum: "bitti", sira, hata: null });
      islem.tamamla();
      if (degisti) this.varyantBellek.delete(ad);
      islem.temizle();
    } catch (h) {
      hata = kisalt(h instanceof Error ? h.message : "çekim yenileme başarısız");
      if (islem) {
        try {
          islem.geriAl();
          this.bellek.delete(ad);
          geriAlindi = true;
        } catch (geriAlma) {
          hata = kisalt(`geri yükleme başarısız: ${geriAlma instanceof Error ? geriAlma.message : "çekim yenileme"}`);
        }
      }
      if (h instanceof KapiIhlali) {
        const sinif = ihlaliSinifla({ islerGercek: this.#islerGercek, isler: k.isler, ad, ihlal: h });
        if (sinif.disarida) this.b.butunluk.kilitle(`ajan başka işin ya da kök kayıtların dosyalarına dokundu (${ad})`);
        this.kurbanlariIsaretle(sinif.kurbanlar, ad);
        this.yaz(ad, { ...this.varOlan(ad, false), kurcalandi: true }, false, false);
      }
    } finally {
      this.bellekTemizle(ad);
    }
    this.cekimYenidenBellek.delete(ad);
    if (hata === null) return;
    const sonuc = { durum: "hata" as const, sira, hata };
    this.cekimYenidenBellek.set(ad, sonuc);
    try {
      cekimYenidenSonucuYaz(k, ad, sonuc);
      if (islem && geriAlindi) {
        islem.tamamla();
        islem.temizle();
      }
      this.cekimYenidenBellek.delete(ad);
    } catch {
      /* durum bellekte kalır */
    }
  }

  private varyantKayitlari(ad: string): VaryantKaydi[] {
    const bellek = this.varyantBellek.get(ad);
    if (bellek) return bellek;
    return varyantDosyasiniOku(this.taslakIsDizini(ad)).map((o) => o.durum === "sirada" || o.durum === "calisiyor"
      ? { ...o, durum: "hata", hata: "varyant koşusu yarıda kaldı" }
      : o);
  }

  private eskiyecekVaryantSayisi(ad: string): number {
    return this.varyantKayitlari(ad).filter((oge) => oge.durum === "bitti").length;
  }

  private varyantlariYaz(ad: string, ogeler: VaryantKaydi[]): void {
    this.varyantBellek.set(ad, ogeler);
    const yol = this.yanKosuDosyasi(ad, path.basename(VARYANT_DOSYASI));
    fs.mkdirSync(path.dirname(yol), { recursive: true });
    jsonYaz(yol, { ogeler });
  }

  varyantlarOku(ad: string, kayitlar?: VaryantKaydi[]) {
    const kayit = this.varOlan(ad, false);
    const dizin = this.taslakIsDizini(ad);
    for (const alt of ["taslak", "onay"]) taslakDizininiDenetle(path.join(dizin, alt));
    const onayli = this.onayliMetinOku(ad)?.trim() ?? "";
    const { govde } = kancayiAyir(onayli, kayit.oyun);
    const azami = kelimeAzamiOku(this.b.k.depo);
    let adayKancalar: string[] = [];
    try {
      const taslak = z.object({ kanca_varyantlari: z.array(z.string()) }).safeParse(jsonOku(path.join(dizin, "taslak/metin.json"), 64 * 1024));
      if (taslak.success) adayKancalar = taslak.data.kanca_varyantlari;
    } catch {
      /* okunamayan taslakta aday gösterilmez */
    }
    const adaylar = adayKancalar.map((kanca, sira) => {
      const neden = this.varyantMetinSorunu(kanca, govde, kayit, azami);
      return { sira, kanca, gecerli: neden === null, neden, karakter: Array.from(varyantMetni(kanca, govde)).length };
    });
    const karakter = adaylar[0]?.karakter ?? Array.from(onayli).length;
    const ogeler = (kayitlar ?? this.varyantKayitlari(ad)).map(({ kimlik, kanca, durum, sure_sn, kontrol, hata, medya, olusturma }) =>
      ({ kimlik, kanca, durum, sure_sn, kontrol, hata, medya, olusturma }));
    const kaynaklar_var = tabloKaynaklariVar(donmusTabloOku(this.b.k, ad, kayit));
    return { adaylar, ogeler, ucret: { saglayici: "cartesia" as const, karakter, govde_karakter: Array.from(govde).length }, kaynaklar_var };
  }

  private varyantMetinSorunu(kanca: string, govde: string, kayit: IsKaydi, azami: number): string | null {
    if (govde.trim() === "") return "onaylı metin tek cümle: varyant için gövde yok";
    if (/[\n\r]/u.test(kanca)) return "kanca tek cümle olmalı";
    if (kanca.trim() === "" || kanca.length > 400 || gizliKarakterVar(kanca)) return "kanca 1–400 karakter olmalı ve gizli karakter içermemeli";
    if (kancayiAyir(kanca, kayit.oyun).govde.trim() !== "") return "kanca tek cümle olmalı";
    return metinSorunu(varyantMetni(kanca, govde), kayit.oyun, azami);
  }

  private anlatimZamanlariniOku(dizin: string) {
    taslakDizininiDenetle(path.join(dizin, "zaman"));
    return anlatimZamanlariniDogrula(jsonOku(path.join(dizin, ZAMAN_DOSYASI), ZAMAN_AZAMI));
  }

  varyantBaslat(ad: string, kanca: string) {
    this.kilitDenetle();
    const kayit = this.varOlan(ad, false);
    const tablo = this.bitmisIsKapisi(ad, kayit);
    this.yanKosuBosMu(ad);
    this.yanKosuToparlamaKapisi(ad);
    const { kanca: eskiKanca, govde } = kancayiAyir(tablo.metin, kayit.oyun);
    const neden = this.varyantMetinSorunu(kanca, govde, kayit, kelimeAzamiOku(this.b.k.depo));
    if (neden !== null) throw new Reddedildi(neden);
    this.kaynakKapisi(tablo);
    const ogeler = this.varyantKayitlari(ad);
    const isler = new Set(isListele(this.b.k));
    const kimlik = VaryantKimligi.options.find((v) => {
      const adayi = varyantIsAdi(ad, v);
      return !ogeler.some((o) => o.kimlik === v) && !this.bellek.has(adayi) && !isler.has(adayi) &&
        !fs.lstatSync(isYolu(this.b.k, adayi), { throwIfNoEntry: false });
    });
    if (kimlik === undefined) throw new Cakisma("en çok üç varyant üretilebilir", "sinir");
    this.anlatimZamanlariniOku(tablo.dizin);
    const varyantAd = varyantIsAdi(ad, kimlik);
    this.yeniVaryantMedyaYolu(tablo.paket, kimlik);
    this.diskDenetle();
    const kayitlar: VaryantKaydi[] = [...ogeler, { kimlik, kanca: kanca.trim(), durum: "sirada", sure_sn: null, kontrol: null, hata: null, medya: null, olusturma: this.simdi() }];
    const yanit = this.varyantlarOku(ad, kayitlar);
    yanit.ucret.karakter = Array.from(varyantMetni(kanca, govde)).length;
    this.varyantBellek.set(ad, kayitlar);
    void this.b.sira.ekle(`varyant:${ad}:${kimlik}`, (sinyal) =>
      this.varyantKosusu(ad, varyantAd, eskiKanca, govde, tablo.sha, kayitlar, sinyal)).catch((h: unknown) => {
      if (h instanceof Cakisma) {
        this.varyantBellek.set(ad, ogeler);
        return;
      }
      this.varyantBellek.set(ad, [...ogeler, { ...kayitlar.at(-1)!, durum: "hata", hata: "varyant koşusu tamamlanamadı" }]);
    });
    return yanit;
  }

  varyantMedyaPaketi(ad: string, kimlik: string): string {
    const kayit = this.varOlan(ad, false);
    if (!VaryantKimligi.safeParse(kimlik).success || kayit.asama !== "bitti" || !kayit.paket ||
        !this.varyantKayitlari(ad).some((o) => o.kimlik === kimlik && o.durum === "bitti")) throw new Bulunamadi("medya bulunamadı");
    return muzikDegisimPaketYolu(this.b.k, ad, kayit.paket).paket;
  }

  private yeniVaryantMedyaYolu(paket: string, kimlik: VaryantKaydi["kimlik"]): string {
    const kancalar = path.join(paket, "kancalar");
    taslakDizininiDenetle(kancalar);
    const hedef = path.join(kancalar, `${kimlik}.mp4`);
    if (fs.lstatSync(hedef, { throwIfNoEntry: false })) throw new Reddedildi("varyantın paket videosu zaten var");
    return hedef;
  }

  private async varyantKosusu(ad: string, varyantAd: string, eskiKanca: string, govde: string, anaSha: string, ogeler: VaryantKaydi[], sinyal: AbortSignal): Promise<void> {
    const { k, motor } = this.b;
    const sonuc = { ...ogeler.at(-1)!, durum: "calisiyor" as VaryantKaydi["durum"] };
    const kayitlar = [...ogeler.slice(0, -1), sonuc];
    let yayinlanan: string | undefined;
    let dizinOlusturuldu = false;
    try {
      this.yanKosuToparlamaKapisi(ad);
      const anaKapi = () => {
        sinyal.throwIfAborted();
        const kayit = this.varOlan(ad, false);
        const tablo = this.bitmisIsKapisi(ad, kayit);
        if (tablo.sha !== anaSha) throw new Reddedildi("ana çekim tablosu değişmiş");
        this.kaynakKapisi(tablo);
        return { kayit, tablo };
      };
      const { kayit, tablo } = anaKapi();
      const dizin = this.taslakIsDizini(varyantAd);
      const kaynakBagi = `../${ad}/kaynak`;
      const metin = varyantMetni(sonuc.kanca, govde) + "\n";
      for (const alt of ["ses", "dokum"]) taslakDizininiDenetle(path.join(tablo.dizin, alt));
      const eskiZaman = this.anlatimZamanlariniOku(tablo.dizin);
      const hedef = this.yeniVaryantMedyaYolu(tablo.paket, sonuc.kimlik);
      if (this.bellek.has(varyantAd)) throw new Cakisma("varyant iş adı kullanımda", "kullanimda");
      this.varyantlariYaz(ad, kayitlar); // ücretli çağrıdan önce slot diskte ayrılır
      fs.mkdirSync(dizin);
      dizinOlusturuldu = true;
      fs.writeFileSync(path.join(dizin, "metin.txt"), metin, { flag: "wx" });
      fs.symlinkSync(kaynakBagi, path.join(dizin, "kaynak"), "dir");
      fs.mkdirSync(path.join(dizin, "ses"));
      for (const alt of ["kaynaklar.json", "ses/muzik.wav", "ses/muzik.json"]) {
        duzDosyayiKopyala(path.join(tablo.dizin, alt), path.join(dizin, alt));
      }
      this.varyantKontrolGirdileri(tablo, dizin);

      const varyantKapi = () => {
        anaKapi();
        this.taslakIsDizini(varyantAd);
        taslakDizininiDenetle(dizin);
        for (const alt of ["ses", "ses/anlatim", "zaman", "cikti", "kontrol", "ara", "ara/cekim", "dokum"]) taslakDizininiDenetle(path.join(dizin, alt));
        const kaynak = path.join(dizin, "kaynak");
        const metinDosyasi = duzDosyaOku(path.join(dizin, "metin.txt"), undefined, 64 * 1024);
        if (!fs.lstatSync(kaynak).isSymbolicLink() || fs.readlinkSync(kaynak) !== kaynakBagi ||
            gercekYol(kaynak) !== gercekYol(path.join(tablo.dizin, "kaynak")) ||
            !isDeepStrictEqual(jsonOku(path.join(dizin, "kaynaklar.json"), CEKIMLER_AZAMI), tablo.kaynaklar) ||
            fs.lstatSync(path.join(dizin, "kanca"), { throwIfNoEntry: false }) ||
            fs.lstatSync(path.join(dizin, "is.json"), { throwIfNoEntry: false }) ||
            metinDosyasi.tur !== "dosya" || metinDosyasi.kesik || metinDosyasi.bytes.toString("utf8") !== metin) {
          throw new Reddedildi("varyant girdileri değişmiş");
        }
        if (sonuc.cekimler_sha) cekimleriDogrula(k, varyantAd, sonuc.cekimler_sha);
      };
      varyantKapi();
      this.diskDenetle();
      await motor.seslendir(varyantAd, sinyal);
      varyantKapi();
      await motor.sik(varyantAd, sinyal);
      varyantKapi();
      await motor.zaman(varyantAd, sinyal);
      varyantKapi();

      const yeniZaman = this.anlatimZamanlariniOku(dizin);
      const esle = zamanEsle(eskiZaman, yeniZaman, eskiKanca, sonuc.kanca, govde);
      const cekimler = tablo.cekimler.map((c) => {
        const yeni = zamanAlanlariniEsle(c, ["bas", "son"], esle);
        const bas = c.bas as number;
        const yeniBas = yeni.bas as number;
        // Montaj katmanları ve saniye cinsinden kadrajı çekimin kendi saatinde okur.
        const yerelEsle = (t: number) => esle(bas + t) - yeniBas;
        for (const alan of ["isaret", "katman"]) {
          if (alan in c) yeni[alan] = zamanDizisiniEsle(c[alan], ["bas", "son"], yerelEsle);
        }
        if ("kadraj" in c) yeni.kadraj = zamanDizisiniEsle(c.kadraj, ["t"], yerelEsle);
        if (c.kart && typeof c.kart === "object") yeni.kart = zamanAlanlariniEsle(c.kart as Record<string, unknown>, ["bas"], yerelEsle);
        return yeni;
      });
      const ayar = { ...tablo.ayar };
      // Varyant dizininde is.json yoktur. Eski GTA tablolarında oyuna özgü ek adlar yalnız ana kayıtta olabilir.
      if (!("oyun" in ayar) && !isDeepStrictEqual(oyunBilgisi(kayit.oyun), oyunBilgisi(null))) ayar.oyun = kayit.oyun;
      for (const alan of ["sayac", "flas"]) {
        if (alan in ayar) ayar[alan] = zamanDizisiniEsle(ayar[alan], ["t"], esle);
      }
      const sfx = zamanDizisiniEsle(tablo.sfx, ["t"], esle);
      const boyutOlc: BoyutOlcer = (yol) => {
        const goreli = path.relative(dizin, yol);
        const asil = path.resolve(tablo.dizin, goreli);
        if (!icinde(yol, path.join(dizin, "kaynak")) || gercekYol(asil) !== gercekYol(yol)) throw new Reddedildi("varyant kaynak yolu reddedildi");
        return (this.b.boyutOlcer ?? ffprobeBoyut)(asil, tablo.dizin);
      };
      const sureOlc = this.b.sureOlcer ?? ffprobeSure;
      sonuc.sure_sn = sureOlc(path.join(dizin, "ses/anlatim.wav"));
      // Whisper süresi yuvarlanabilir. Son sınırın WAV ile farkını ortak kapı denetler.
      sonuc.cekimler_sha = cekimleriKur(k, varyantAd, kayit, { ayar, cekimler }, sureOlc, boyutOlc, undefined, undefined, { donmus: { ayar, sfx } });
      varyantKapi();
      await motor.kur(varyantAd, sinyal);
      varyantKapi();
      const kontrol = await motor.kontrol(varyantAd, sinyal);
      varyantKapi();
      const rapor = kontrolAyristir(kontrol.rapor);
      if (!rapor.var) throw new Reddedildi("varyant kontrol raporu okunamadı");
      sonuc.kontrol = { gecti: kontrol.gecti && rapor.gecti === true, dusen: rapor.dusen.length, uyari: rapor.uyari.length };
      if (!sonuc.kontrol.gecti) throw new Reddedildi("varyant kontrolü geçmedi");

      this.yeniVaryantMedyaYolu(tablo.paket, sonuc.kimlik);
      fs.mkdirSync(path.dirname(hedef), { recursive: true });
      const gecici = `${hedef}.${randomUUID()}.tmp`;
      try {
        duzDosyayiKopyala(path.join(dizin, "cikti", `${varyantAd}.mp4`), gecici);
        fs.renameSync(gecici, hedef);
        yayinlanan = hedef;
      } finally {
        fs.rmSync(gecici, { force: true });
      }
      sonuc.durum = "bitti";
      sonuc.medya = `/api/is/${ad}/varyant/${sonuc.kimlik}/medya/video`;
      this.varyantlariYaz(ad, kayitlar);
      this.varyantBellek.delete(ad);
    } catch (h) {
      sonuc.durum = "hata";
      sonuc.hata = kisalt(h instanceof Error ? h.message : "varyant üretilemedi");
      sonuc.medya = null;
      try {
        if (yayinlanan) fs.rmSync(yayinlanan, { force: true });
        this.varyantlariYaz(ad, kayitlar);
        this.varyantBellek.delete(ad);
      } catch {
        /* durum bellekte kalır, diskte ayrılmış ücretli slot tekrar kullanılmaz */
      }
    } finally {
      try {
        if (dizinOlusturuldu) varyantArtiklariniSil(k, varyantAd, true);
      } catch {
        console.warn(`varyant geçici dosyaları temizlenemedi (${varyantAd})`);
      }
    }
  }

  private varyantKontrolGirdileri(tablo: NonNullable<ReturnType<typeof donmusTabloOku>>, dizin: string): void {
    const sfx = z.array(SfxYolu).parse(tablo.sfx ?? []);
    if (sfx.length > 0) {
      taslakDizininiDenetle(path.join(tablo.dizin, "ses/sfx"));
      fs.mkdirSync(path.join(dizin, "ses/sfx"));
      for (const dosya of new Set(sfx.map((s) => s.dosya))) duzDosyayiKopyala(path.join(tablo.dizin, dosya), path.join(dizin, dosya));
    }
    const dokum = path.join(tablo.dizin, "dokum");
    if (!fs.existsSync(dokum)) return;
    const hedef = path.join(dizin, "dokum");
    fs.mkdirSync(hedef);
    for (const girdi of fs.readdirSync(dokum)) {
      if (girdi.endsWith(".txt")) duzDosyayiKopyala(path.join(dokum, girdi), path.join(hedef, girdi));
    }
  }

  surdur(ad: string, onay: { ucretli_onay?: boolean; metin_sha256?: string } = {}): IsKaydi {
    this.kilitDenetle();
    this.bosta();
    const kayit = this.varOlan(ad);
    this.kurcalandiDenetle(kayit);
    // goruntu_yetersiz (kaynaklar silinmişti) yalnız hazırlıkta olur; sürdürme topla'dan yeniden başlar.
    const yetersiz = kayit.durum === "goruntu_yetersiz" && kayit.asama === "hazirlik";
    if (!yetersiz && kayit.durum !== "hata" && kayit.durum !== "durduruldu" && kayit.durum !== "yarida") {
      throw new Cakisma("iş sürdürülemez durumda");
    }
    if (kayit.asama === "bitti") throw new Cakisma("iş zaten bitti");
    if (kayit.asama === "metin_onayi") {
      // Yan koşu (düzelt/denetle) başarısız olmuştu: devam edilecek adım yok, kullanıcı yeniden dener.
      const yeni: IsKaydi = { ...kayit, durum: "bekliyor", hata: null };
      this.girisYaz(ad, yeni);
      return structuredClone(yeni);
    }
    if (kayit.asama === "uretim" && kayit.onayli_metin_sha === null) throw new Reddedildi("onaylı metin yok; metni yeniden onayla");
    if (ilkBitmeyen(kayit) !== "temizlik") this.diskDenetle(); // indirme ve render yer ister (temizlik yer açar: atlanır)
    if (kayit.asama === "uretim" && kayit.adimlar.seslendir !== "bitti") {
      if (onay.ucretli_onay !== true || !onay.metin_sha256) {
        throw new Reddedildi("Cartesia ücreti için açık onay gerekli", "ucretli_onay_gerekli");
      }
      if (onay.metin_sha256 !== kayit.onayli_metin_sha) throw new Cakisma("onaylı metin değişti", "metin_degisti");
    }
    let yeni = kayit;
    // Eski oturum, silinmiş kaynakların görüntüleriyle kurulmuştu: yeni indirmeyle yeni oturum.
    if (yetersiz) yeni = { ...sifirla(kayit, ["topla"]), oturum: null };
    if (kayit.asama === "hazirlik" && kayit.adimlar.onay !== "bitti") {
      // Onay bir tıklamayla verilir; sürdürme onu yeniden çalıştırmaz. Yalnız motorun kuyruk kaydı bu
      // adayı zaten onaylı gösteriyorsa (motor çağrılmadan) adım bitmiş sayılır.
      const dizin = this.kuyrukDizinleri.get(kayit.oyun.ad);
      let onayli = false;
      try {
        onayli = dizin !== undefined && this.kuyrukOnayliMi(dizin, kayit.aday);
      } catch {
        onayli = false;
      }
      if (!onayli) throw new Reddedildi("onay tamamlanmadı; konuyu yeniden seç");
      try {
        this.kartKumesiDenetle(kayit, this.kuyrukKaydi(dizin ?? "", kayit.aday));
      } catch {
        throw new Reddedildi(KONU_DEGISTI);
      }
      if (yeni.adimlar.onay === "hata") yeni = sifirla(yeni, ["onay"]);
      yeni = gecis(gecis(yeni, "onay", "suruyor"), "onay", "bitti");
    }
    const ilk = ilkBitmeyen(yeni);
    if (ilk !== null && yeni.adimlar[ilk] === "hata") {
      const sesHatasi = ilk === "kontrol" && yeni.hata?.adim === "kontrol" && yeni.hata.ileti.startsWith(SES_KONTROL_HATASI);
      yeni = sifirla(yeni, [sesHatasi ? "kur" : ilk]);
    }
    // Turları tükenmiş iş: sürdür, insanın "yeniden dene" kararıdır; tur sıfırlanır, kurgu baştan (ses yeniden üretilmez).
    if (kayit.asama === "uretim" && kayit.tukendi === true) {
      yeni = {
        ...sifirla(yeni, ["kurgu"]), kontrol_turu: 0, on_kapi_turu: 0, son_red: null, bakis: null, taslak_hazir: false, tukendi: false,
        ...(kayit.gecen_surum == null && kayit.bakis_turu !== undefined ? { bakis_turu: null } : {}),
      };
    }
    yeni = { ...yeni, durum: "sirada", hata: null };
    // Boş sırada kayıt hemen yazılabilir. Sonraya bırakılan yazım, bu iş ajana
    // geçtiğinde sıranın başında kalıp ikinci işin ön koşusunu engellerdi.
    const yazimOnce = this.b.onKosu === undefined || this.b.sira.calisan() === null;
    this.girisYaz(ad, yeni, yazimOnce);
    if (kayit.asama === "hazirlik") {
      this.kuyrugaAl(ad, "hazirlik", (sinyal, takip) => this.hazirlikKosusu(ad, sinyal, takip));
    } else {
      this.kuyrugaAl(ad, "uretim", (sinyal, takip, tasinanKontrol) => this.uretimKosusu(ad, sinyal, takip, { tasinanKontrol }));
    }
    if (!yazimOnce) this.yazimiSirala(ad);
    return structuredClone(yeni);
  }

  // ---- iç: kayıt ve sıra ----

  private simdi(): string {
    return (this.b.saat ?? (() => new Date()))().toISOString();
  }

  private varOlan(ad: string, bekleyenleriYaz = true): IsKaydi {
    const kayit = this.oku(ad, bekleyenleriYaz);
    if (kayit === null) throw new Bulunamadi(`iş bulunamadı: ${ad}`);
    return kayit;
  }

  private kilitDenetle(): void {
    if (this.b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
  }

  private diskDenetle(): void {
    if (this.b.diskBosGb() < AZAMI_DISK_GB) throw new DiskDolu(`disk boş alanı ${AZAMI_DISK_GB} GB'tan az`);
  }

  private kurcalandiDenetle(kayit: IsKaydi): void {
    if (kayit.kurcalandi === true) throw new Reddedildi("iş kurcalandı; konuyu yeniden seç");
  }

  /** Bu işin sırada bekleyen ya da çalışan koşusu yok. */
  private durmusMu(ad: string): boolean {
    const { sira } = this.b;
    const etiket = this.etiket(ad);
    return !sira.calisanlar().some((g) => g.etiket === etiket) && !sira.bekleyenler().includes(etiket) &&
      !isSiliniyor(this.b.k.isler, ad);
  }

  /**
   * Bu adayın bütün işleri (ada göre sıralı). Bellekteki kayıtlara önce bakılır: çalışan işin is.json'ına (motor
   * yazıyor olabilir) dokunulmaz. Diskte yalnız aday anahtarı okunabilen işler eşleşir; tam kayıt okunamıyorsa `kayit` null olur.
   */
  private adayIsleri(aday: string): AdayIsi[] {
    const sonuc: AdayIsi[] = [];
    for (const [ad, k] of this.bellek) if (k.aday === aday) sonuc.push({ ad, kayit: k });
    for (const ad of isListele(this.b.k)) {
      if (this.bellek.has(ad)) continue;
      try {
        const ham = JSON.parse(fs.readFileSync(path.join(isYolu(this.b.k, ad), "is.json"), "utf8")) as { aday?: unknown };
        if (ham.aday !== aday) continue;
      } catch {
        continue; // okunamayan kayıt aday eşleştirmesine katılmaz
      }
      let kayit: IsKaydi | null = null;
      try {
        kayit = isOku(this.b.k, ad);
      } catch {
        kayit = null;
      }
      sonuc.push({ ad, kayit });
    }
    return sonuc.sort((p, q) => (p.ad < q.ad ? -1 : p.ad > q.ad ? 1 : 0));
  }

  private ekIsSec(isler: AdayIsi[]): { ad: string; kardes: NonNullable<IsKaydi["kardes"]>; ilk: AdayIsi | undefined } {
    const sinir = this.b.uretimAyari?.durum().ayni_konu_en_cok ?? 1;
    const sinirIletisi = `bu konudan en çok ${sinir} video açılabilir`;
    if (isler.length >= sinir) throw new Cakisma(sinirIletisi, "sinir");

    const mevcutGrup = isler.find((i) => i.kayit?.kardes)?.kayit?.kardes?.grup;
    const sirali = isler.filter((i) => i.kayit !== null).sort((a, b) => a.kayit!.olusturma.localeCompare(b.kayit!.olusturma));
    const grup = mevcutGrup ?? sirali[0]?.ad;
    if (grup === undefined) throw new Cakisma("bu konu için iş zaten var");
    const ilk = isler.find((i) => i.ad === grup);
    if (ilk?.kayit && gercekYol(isYolu(this.b.k, ilk.ad)) !== path.join(this.#islerGercek, ilk.ad)) {
      throw new Reddedildi("iş dizini beklenen yerde değil");
    }

    const varyantAdlari = new Set<string>();
    for (const [sahip, varyantlar] of this.varyantBellek) {
      for (const varyant of varyantlar) varyantAdlari.add(varyantIsAdi(sahip, varyant.kimlik));
    }
    for (const sira of [2, 3] as const) {
      const ad = isAdiKur(grup, `-${sira}`);
      if (isler.some((i) => i.kayit?.kardes?.grup === grup && i.kayit.kardes.sira === sira)) continue;
      if (varyantAdlari.has(ad) || this.bellek.has(ad) || fs.lstatSync(isYolu(this.b.k, ad), { throwIfNoEntry: false }) || isSiliniyor(this.b.k.isler, ad)) continue;
      return { ad, kardes: { grup, sira }, ilk };
    }
    throw new Cakisma(sinirIletisi, "sinir");
  }

  private adSec(oyunSlug: string, konuSlug: string): string {
    const taban = `${oyunSlug}-${konuSlug}`;
    for (let n = 1; n < 1000; n++) {
      const ad = isAdiKur(taban, n === 1 ? "" : `-${n}`);
      if (!this.bellek.has(ad) && !fs.existsSync(isYolu(this.b.k, ad)) && !isSiliniyor(this.b.k.isler, ad) &&
          !fs.existsSync(tasimaGunluguYolu(this.b.k.isler, ad))) return ad;
    }
    throw new Error("iş adı üretilemedi");
  }

  /** Eşzamanlı giriş yazımı: sıra boşsa diske de yazılır, değilse iş başlayınca yazılır. */
  private girisYaz(ad: string, kayit: IsKaydi, yazimiSirala = true): void {
    const yeni = { ...kayit, guncelleme: this.simdi() };
    this.bellek.set(ad, yeni);
    this.yazilamayan.add(ad);
    if (yazimiSirala) this.yazimiSirala(ad);
  }

  private yazimiSirala(ad: string): void {
    if (this.b.sira.calisan() === null) {
      this.bosalt();
      return;
    }
    // Sıra meşgul: kapı yazımı ihlal sayardı. Kayıt, bu işin küçük bir koşusuyla (sıra sırası gelince) yazılır.
    // Etiketi koşu etiketinden FARKLIDIR: bekleyenler/durdur/durmusMu bu yazım girdisini iş koşusu saymaz ve Durdur onu düşürmez.
    this.b.sira.ekle(YAZ_ONEKI + ad, async () => this.bosalt()).catch(() => undefined);
  }

  /** Sıra boşken ya da sıranın içinden: yazılmamış kayıtlar diske boşaltılır. */
  private bosalt(): void {
    for (const ad of [...this.yazilamayan]) {
      if (isSiliniyor(this.b.k.isler, ad)) continue;
      const kayit = this.bellek.get(ad);
      if (kayit === undefined) {
        this.yazilamayan.delete(ad);
        continue;
      }
      try {
        this.yaz(ad, kayit);
      } catch {
        continue; // bellekte kalır; sonraki fırsatta yeniden denenir
      }
      this.bellekTemizle(ad);
    }
    if (this.b.butunluk.kilitli) return;
    for (const [ad, baslik] of this.bekleyenBasliklar) {
      if (this.yazilamayan.has(ad) || isSiliniyor(this.b.k.isler, ad)) continue;
      try {
        const kayit = isOku(this.b.k, ad);
        if (kayit !== null && kayit.baslik !== baslik) {
          const dizin = isYolu(this.b.k, ad);
          if (gercekYol(dizin) !== path.join(this.#islerGercek, ad)) throw new AltyapiHatasi("iş dizini beklenen yerde değil");
          isYaz(this.b.k, ad, { ...kayit, baslik });
        }
        const bellek = this.bellek.get(ad);
        if (bellek !== undefined) this.bellek.set(ad, { ...bellek, baslik });
        this.bekleyenBasliklar.delete(ad);
      } catch {
        /* Bir sonraki yazımda yeniden denenir. */
      }
    }
  }

  private bosta(): void {
    if (this.b.sira.calisan() === null && (this.yazilamayan.size > 0 || this.bekleyenBasliklar.size > 0)) this.bosalt();
  }

  private baslikEkle(ad: string, kayit: IsKaydi): IsKaydi {
    const baslik = this.bekleyenBasliklar.get(ad);
    return baslik === undefined ? kayit : { ...kayit, baslik };
  }

  /** Sıranın içinden: bellek ve disk birlikte. Yazım başarısızsa kayıt bellekte kalır. */
  private yaz(ad: string, kayit: IsKaydi, ilkDisk = false, sureTutarla = true): IsKaydi {
    if (fs.existsSync(tasimaGunluguYolu(this.b.k.isler, ad)) && !fs.existsSync(isYolu(this.b.k, ad))) {
      throw new AltyapiHatasi("yarım kalan iş taşıması açılışta kurtarılmalı");
    }
    // Koşu sürerken açılan kardeş, koşunun await öncesinde okuduğu kayıtta henüz bulunmayabilir.
    const kardes = this.bellek.get(ad)?.kardes;
    if (kayit.kardes === undefined && kardes !== undefined) kayit = { ...kayit, kardes };
    kayit = this.baslikEkle(ad, kayit);
    const yeni = { ...(sureTutarla ? this.sureTutarla(ad, kayit) : kayit), guncelleme: this.simdi() };
    if (ilkDisk) {
      // Disk yazımı başarısızsa bellek eski kayıtta kalır (işin kaydı hiç uretim aşamasına geçmiş görünmez).
      isYaz(this.b.k, ad, yeni);
      this.bellek.set(ad, yeni);
      return yeni;
    }
    this.bellek.set(ad, yeni);
    this.yazilamayan.add(ad);
    isYaz(this.b.k, ad, yeni);
    this.yazilamayan.delete(ad);
    return yeni;
  }

  private olay(ad: string, tur: Olay["tur"], ileti: string, adim?: Adim, sureMs?: number | null): void {
    kaydetVeYayinla(this.b.k, this.b.yayin, ad, {
      tur,
      ileti,
      ...(adim !== undefined ? { adim } : {}),
      ...(sureMs !== undefined && sureMs !== null ? { sure_ms: sureMs } : {}),
    });
  }

  private canliMotor(ad: string, adim: "kur" | "kontrol"): (bildirim: MotorCanliBildirim) => void {
    const saat = this.b.saat ?? (() => new Date());
    const baslangic = saat().getTime();
    const kareYolu = path.join(isYolu(this.b.k, ad), SON_KARE_ALT_YOL);
    const kareDurumu = () => {
      try {
        const st = fs.lstatSync(kareYolu, { throwIfNoEntry: false });
        if (st?.isFile() && st.nlink === 1) return { kimlik: `${st.ino}:${st.mtimeMs}`, zaman: st.mtime.toISOString() };
      } catch {
        // Önizleme telemetrisi render'ı durdurmaz.
      }
      return undefined;
    };
    let oncekiKare = adim === "kur" ? kareDurumu()?.kimlik : undefined;
    let yuzde: number | null = 0;
    return (bildirim) => {
      if (bildirim.cesit === "ilerleme") yuzde = bildirim.yuzde;
      const kare = adim === "kur" ? kareDurumu() : undefined;
      const yeniKare = kare !== undefined && kare.kimlik !== oncekiKare;
      if (bildirim.cesit === "son_kare" && !yeniKare) return;
      const zaman = saat();
      const gecen = Math.max(0, zaman.getTime() - baslangic);
      const kalan = yuzde !== null && yuzde > 0 ? Math.round(gecen * (100 - yuzde) / yuzde) : null;
      const yayinlandi = this.b.yayin.canliIsOlayi(this.b.k, ad, {
        tur: "motor", adim, ileti: yeniKare ? "son render karesi" : `${adim} ilerlemesi`,
        ilerleme: { yuzde, kalan_sure_tahmini_ms: kalan },
        ...(yeniKare ? { ek: { cesit: "son_kare", medya_anahtari: "son-kare", uretim_zamani: kare.zaman } } : {}),
      }, zaman);
      if (yayinlandi && yeniKare) oncekiKare = kare.kimlik;
    };
  }

  private async anlatimZarfiniKaydet(ad: string, onKosu: boolean): Promise<void> {
    const yol = path.join(isYolu(this.b.k, ad), "ses", "anlatim.wav");
    try {
      if (gercekYol(path.dirname(yol)) !== path.join(this.#islerGercek, ad, "ses")) return;
      const wav = duzDosyaOku(yol, undefined, 32 * 1024 * 1024);
      if (wav.tur !== "dosya" || wav.kesik) return;
      const zarf = await sesZarfi(wav.bytes);
      if (zarf === null) return;
      const olay = { tur: "motor", adim: "sik", ileti: "anlatım ses zarfı", ek: zarf } as const;
      // Ön koşunun geçici numarası istemciye verilmez. Aktarımda asıl günlük numarasıyla yayınlanır.
      if (onKosu) olayEkle(this.b.k, ad, olay);
      else kaydetVeYayinla(this.b.k, this.b.yayin, ad, olay);
    } catch {
      // Anlatım metadatası okunamıyorsa ya da yazılamıyorsa üretim devam eder.
    }
  }

  // ---- iç: adım süre kayıtları ----

  /** Yeni süre kaydı açar ("suruyor"); aynı adımın unutulmuş açık kaydı "tekrar" ile kapanır. En çok son 200 kayıt tutulur. */
  private sureAc(kayit: IsKaydi, adim: Adim): IsKaydi {
    const kapali = this.sureKapat(kayit, (a) => a === adim, "tekrar").kayit;
    const yeni: AdimSuresi = { adim, baslangic: this.simdi(), bitis: null, sure_ms: null, sonuc: "suruyor" };
    return { ...kapali, adim_sureleri: [...(kapali.adim_sureleri ?? []), yeni].slice(-ADIM_SURELERI_AZAMI) };
  }

  /** Seçilen adımların açık ("suruyor") kayıtlarını kapatır; kapananların toplam süresini (en son kapanan) döner. */
  private sureKapat(kayit: IsKaydi, secilen: (a: Adim) => boolean, sonuc: string): { kayit: IsKaydi; sureMs: number | null } {
    const liste = kayit.adim_sureleri;
    if (liste === undefined || !liste.some((e) => e.sonuc === "suruyor" && secilen(e.adim))) return { kayit, sureMs: null };
    const simdi = this.simdi();
    let sureMs: number | null = null;
    const yeni = liste.map((e) => {
      if (e.sonuc !== "suruyor" || !secilen(e.adim)) return e;
      const bitis = e.bitis ?? simdi;
      const fark = Date.parse(bitis) - Date.parse(e.baslangic);
      sureMs = Number.isFinite(fark) ? Math.max(0, Math.round(fark)) : null;
      return { ...e, bitis, sure_ms: sureMs, sonuc };
    });
    return { kayit: { ...kayit, adim_sureleri: yeni }, sureMs };
  }

  /** Adımı artık "suruyor" olmayan açık kayıtlar (adım bitmeden sıfırlandı) "tekrar" ile kapanır; kayıt yazılmadan hemen önce. */
  private sureTutarla(ad: string, kayit: IsKaydi): IsKaydi {
    return this.sureKapat(kayit, (a) => kayit.adimlar[a] !== "suruyor" && !this.ajanSureleri.has(`${ad}:${a}`), "tekrar").kayit;
  }

  /** Düzeltme ajanı sürerken süresi `kurgu` kaydına yazılır; adım durum makinesi (kontrol/kurgu) değişmediği için tutarlama bu kayıtları kapatmaz. */
  private readonly ajanSureleri = new Set<string>();

  /** Adımın açık süre kaydını kapatır (yazım hatası yutulur: asıl hata ya da akış bozulmasın). */
  private sureyiKapat(ad: string, adim: Adim, sonuc: string): void {
    try {
      this.yaz(ad, this.sureKapat(this.varOlan(ad), (a) => a === adim, sonuc).kayit);
    } catch {
      /* kayıt bellekte kalır; sonraki yazım tutarlar */
    }
  }

  private etiket(ad: string): string {
    return "is:" + ad;
  }

  /**
   * İşin koşusunu sıraya alır. Dönen söz hiçbir zaman reddedilmez: koşu bitince (ya da hiç çalışmadan
   * düşürülünce) işin son kaydıyla çözülür.
   */
  private kuyrugaAl(ad: string, tur: Tur, govde: (sinyal: AbortSignal, takip: Takip, kontrol?: KontrolSonucu) => Promise<void>, birak?: () => void, durumKoru = false): Promise<IsKaydi | null> {
    const takip: Takip = { adim: null, asama: "başlangıç", durumKoru };
    let onKosuSonucu: OnKosuSonucu | undefined;
    let tasindi = false;
    let tasinanKontrol: KontrolSonucu | undefined;
    const hazirligiAt = (): void => {
      if (onKosuSonucu === undefined) return;
      this.b.yayin.onKosuKaresiniBirak(onKosuSonucu.alan.k, ad);
      this.hazirligiAt(ad, onKosuSonucu.alan.yol);
      onKosuSonucu = undefined;
    };
    const secenek = this.b.onKosu === undefined || tur === "yan" ? undefined : {
      onKosu: async (sinyal: AbortSignal): Promise<"duraklat"> => {
        try {
          onKosuSonucu = await this.onKosuyuYurut(ad, tur, sinyal);
        } catch {
          onKosuSonucu = undefined;
        }
        return "duraklat";
      },
      tasima: (): void => {
        if (onKosuSonucu === undefined) return;
        const sonuc = onKosuSonucu;
        // Geri alma da başarısız olursa günlük ve klon açılış kurtarmasına kalır.
        onKosuSonucu = undefined;
        try {
          tasindi = this.onKosuTasima(ad, sonuc);
        } finally {
          this.b.yayin.onKosuKaresiniBirak(sonuc.alan.k, ad);
        }
        if (tasindi) tasinanKontrol = sonuc.kontrol;
        else this.hazirligiAt(ad, sonuc.alan.yol);
      },
    };
    const son = (): IsKaydi | null => {
      try {
        return this.bellek.get(ad) ?? isOku(this.b.k, ad);
      } catch {
        return null;
      }
    };
    return this.b.sira
      .ekle(this.etiket(ad), async (sinyal) => {
        try {
          hazirligiAt();
          if (sinyal.aborted) throw iptalHatasi();
          this.kilitDenetle(); // sırada beklerken sunucu kilitlenmiş olabilir
          if (!tasindi) this.yaz(ad, this.varOlan(ad));
          await govde(sinyal, takip, tasinanKontrol);
          if (tur === "uretim" && this.varOlan(ad).asama === "bitti") this.b.isBitti?.();
        } catch (h) {
          this.basarisiz(ad, tur, takip, h);
        } finally {
          birak?.();
          this.bellekTemizle(ad);
        }
        return son();
      }, secenek)
      .catch((h: unknown): IsKaydi | null => {
        // İş hiç çalışmadı (durdur ile sıradan düşürüldü) ya da hata kaydı yazılamadı.
        hazirligiAt();
        birak?.();
        if (!durumKoru) this.calismadanDustu(ad, tur, h);
        return son();
      });
  }

  private hazirligiAt(ad: string, yol: string): void {
    try {
      hazirlikKapat(yol);
    } catch {
      console.warn(`ön koşu hazırlık alanı silinemedi (${ad})`);
    }
  }

  private onKosuTasima(ad: string, { alan, ilkKayit }: OnKosuSonucu): boolean {
    if (this.b.butunluk.kilitli) return false;
    let kayit: IsKaydi;
    try {
      const { baslik, kardes, guncelleme, ...icerik } = this.varOlan(ad, false);
      const { baslik: _baslik, kardes: _kardes, guncelleme: _guncelleme, ...ilkIcerik } = ilkKayit;
      // Başlık ve kardeş bilgisi taşınan çıktıyı etkilemez. Müzik/stil gibi bir seçim
      // değiştiyse iş güncel bellek kaydıyla normal yoldan sürer.
      if (!isDeepStrictEqual(icerik, ilkIcerik)) return false;
      const kopya = isOku(alan.k, ad);
      if (kopya === null) return false;
      kayit = { ...kopya, baslik, ...(kardes === undefined ? {} : { kardes }), guncelleme: this.simdi() };
      isYaz(alan.k, ad, kayit);
    } catch {
      return false;
    }
    return hazirligiTasi(this.b.k, ad, alan, (olaylar) => {
      this.bellek.set(ad, kayit);
      this.yazilamayan.delete(ad);
      for (const olay of olaylar) this.b.yayin.isOlayiYayinla(this.b.k, ad, olay);
    });
  }

  private async onKosuyuYurut(ad: string, tur: "hazirlik" | "uretim", sinyal: AbortSignal): Promise<OnKosuSonucu | undefined> {
    const secenek = this.b.onKosu;
    if (secenek === undefined || sinyal.aborted || this.b.butunluk.kilitli) return;
    const kayit = this.varOlan(ad, false);
    const ilk = ilkBitmeyen(kayit);
    if (kayit.kurcalandi || kayit.asama !== tur || ilk === null || (tur === "hazirlik"
      ? ilk !== "onay" && ilk !== "topla"
      : kayit.onayli_metin_sha === null || !ON_KOSU_URETIM_ADIMLARI.has(ilk))) return;

    const alan = hazirlikAc(this.b.k, ad, secenek.kok);
    if (alan === null) return;
    const ilerleme: OnKosuIlerlemesi = { ilerledi: false };
    const takip: Takip = { adim: null, asama: "ön koşu", durumKoru: false };
    let tamamlandi = false;
    try {
      this.b.yayin.onKosuKokunuIsaretle(alan.k);
      const kopya = new IsAkisi({ ...this.b, k: alan.k, motor: secenek.motor(alan.k), onKosu: undefined }, this.sureKoku);
      kopya.yaz(ad, kayit);
      if (tur === "hazirlik") {
        const kuyruk = this.kuyrukDizinleri.get(kayit.oyun.ad) ?? path.join(this.b.k.kuyruk, kayit.aday.includes("--") ? kayit.aday.split("--", 1)[0]! : "");
        if (!icinde(kuyruk, this.b.k.kuyruk)) return;
        const dizin = path.join(alan.k.kuyruk, path.relative(this.b.k.kuyruk, kuyruk));
        if (ilk === "onay") {
          const motorKaydi = kopya.kuyrukKaydi(dizin, kayit.aday);
          if (motorKaydi?.durum !== "onaylandi") return;
          kopya.kartKumesiDenetle(kayit, motorKaydi);
          kopya.yaz(ad, gecis(gecis(kayit, "onay", "suruyor"), "onay", "bitti"));
        }
        ilerleme.ilerledi = await kopya.toplaKos(ad, dizin, sinyal, takip);
      } else {
        await kopya.uretimKosusu(ad, sinyal, takip, { onKosu: ilerleme });
      }
      tamamlandi = true;
    } finally {
      const temiz = alan.koklerDegismedi();
      if (!temiz) console.warn(`ön koşu yan kökleri değiştirdi; hazırlık atıldı (${ad})`);
      if (!tamamlandi || !temiz || sinyal.aborted || !ilerleme.ilerledi) {
        this.b.yayin.onKosuKaresiniBirak(alan.k, ad);
        this.hazirligiAt(ad, alan.yol);
        tamamlandi = false;
      }
    }
    if (tamamlandi) return { alan, ilkKayit: kayit, kontrol: ilerleme.kontrol };
  }

  /** Disk güncelse ve bu işin bekleyen başka koşusu yoksa bellek kaydı bırakılır. */
  private bellekTemizle(ad: string): void {
    if (this.yazilamayan.has(ad)) return;
    if (this.b.sira.bekleyenler().includes(this.etiket(ad))) return;
    this.bellek.delete(ad);
  }

  private calismadanDustu(ad: string, tur: Tur, h: unknown): void {
    const kayit = this.bellek.get(ad);
    if (kayit === undefined) return;
    const yeni: IsKaydi =
      tur === "yan"
        ? { ...kayit, durum: "bekliyor" }
        : { ...kayit, durum: "durduruldu", hata: h instanceof Error && h.name !== "Cakisma" ? { adim: null, ileti: h.message } : null };
    this.girisYaz(ad, yeni);
  }

  /**
   * Başka bir işin dosyalarına dokunulduysa o işler kurcalanmış sayılır (hata + kurcalandi). Sıranın içinden
   * (kapı döndükten sonra) çağrılır; hem bellekteki hem diskteki kayıt güncellenir. Okunamayan kayıt atlanır
   * (sunucu zaten kilitlidir).
   */
  kurbanlariIsaretle(adlar: string[], haric: string | null = null): void {
    for (const x of adlar) {
      if (x === haric || !adGecerli(x)) continue;
      let kayit = this.bellek.get(x);
      if (kayit === undefined) {
        try {
          kayit = isOku(this.b.k, x) ?? undefined;
        } catch {
          kayit = undefined;
        }
      }
      if (kayit === undefined) continue;
      try {
        this.yaz(x, kurbanKaydi(kayit));
      } catch {
        /* kayıt bellekte kalır (yaz bunu zaten yaptı) */
      }
      try {
        this.olay(x, "hata", KURBAN_ILETISI);
      } catch {
        /* olay günlüğü yazılamıyorsa kayıt yine de güncellenir */
      }
      this.bellekTemizle(x);
    }
  }

  private basarisiz(ad: string, tur: Tur, takip: Takip, h: unknown): void {
    // Kilit kararı, kayıt bulunamasa bile ilk iş olarak verilir.
    let disarida = false;
    if (h instanceof KapiIhlali) {
      const sinif = ihlaliSinifla({ islerGercek: this.#islerGercek, isler: this.b.k.isler, ad, ihlal: h });
      disarida = sinif.disarida;
      if (disarida) this.b.butunluk.kilitle(`ajan başka işin ya da kök kayıtların dosyalarına dokundu (${ad})`);
      this.kurbanlariIsaretle(sinif.kurbanlar, ad);
    }
    let kayit = this.bellek.get(ad);
    if (kayit === undefined) {
      try {
        kayit = isOku(this.b.k, ad) ?? undefined;
      } catch {
        kayit = undefined;
      }
    }
    if (kayit === undefined) return;
    const adim = takip.adim;
    const adimiYap = (k: IsKaydi, yeni: "bekliyor" | "hata"): IsKaydi => (adim !== null && k.adimlar[adim] === "suruyor" ? gecis(k, adim, yeni) : k);

    let yeni: IsKaydi;
    let olayIletisi: string;
    let sureMs: number | null = null;
    const iptal = h instanceof Error && h.name === "AbortError";
    // Koşu bu adımda kesildi: açık süre kaydı (adım başka bir yerde sıfırlanmış olsa da) kapanır.
    if (adim !== null) {
      const kapanan = this.sureKapat(kayit, (a) => a === adim, iptal ? "iptal" : "hata");
      kayit = kapanan.kayit;
      sureMs = kapanan.sureMs;
    }
    if (iptal) {
      yeni = { ...adimiYap(kayit, "bekliyor"), durum: takip.durumKoru ? kayit.durum : tur === "yan" ? "bekliyor" : "durduruldu", hata: takip.durumKoru ? kayit.hata : null };
      olayIletisi = `${takip.asama} iptal edildi`;
    } else if (h instanceof KapiIhlali) {
      // Ajan, izinli alanın dışındaki dosyalara dokundu: bunlara artık güvenilmez. Başka bir işin ya da
      // kuyruk/keşif/inceleme/işlenen kayıtlarının bozulması sunucuyu kilitler; yalnız kendi iş dizini
      // kurcalandıysa o iş kurcalandı sayılır (sürdürülemez, konu yeniden seçilir).
      let ileti = `kapı ihlali: ${h.ihlaller.map((i) => i.yol).join(", ")}`;
      if (disarida) ileti += "; sunucu kilitlendi";
      yeni = { ...adimiYap(kayit, "hata"), durum: "hata", hata: { adim, ileti }, kurcalandi: true };
      olayIletisi = `kapı ihlali (${takip.asama}): ajan izinli alanın dışına dokundu`;
    } else if (h instanceof Kilitli) {
      const ileti = KILIT_ILETISI;
      // Başka bir ajanın kurbanı olarak işaretlenmiş iş kendi (daha açıklayıcı) kaydını korur.
      yeni = kayit.kurcalandi === true ? kayit : { ...adimiYap(kayit, "hata"), durum: "hata", hata: { adim, ileti } };
      olayIletisi = `sunucu kilitli (${takip.asama})`;
    } else {
      let ileti: string;
      if (h instanceof MotorHatasi) ileti = `${h.komut}: ${h.sonSatirlar.slice(-5).join(" | ")}`.trim();
      else if (h instanceof Error && h.name === "AjanCiktiHatasi") ileti = h.message;
      else ileti = `${takip.asama} başarısız: ${h instanceof Error ? h.message : "bilinmeyen hata"}`;
      // Yan koşuda (düzelt/denetle) iş metin onayında kalır; kullanıcı yeniden deneyebilir.
      yeni = { ...adimiYap(kayit, "hata"), durum: takip.durumKoru ? kayit.durum : tur === "yan" ? "bekliyor" : "hata", hata: { adim, ileti } };
      olayIletisi = kisalt(ileti);
    }
    try {
      this.olay(ad, "hata", olayIletisi, adim ?? undefined, sureMs); // tur "hata" kalır; adım ve süre ek bilgidir
    } catch {
      /* olay günlüğü yazılamıyorsa kayıt yine de güncellenir */
    }
    try {
      this.yaz(ad, yeni);
    } catch {
      /* kayıt bellekte kalır (yaz bunu zaten yaptı) */
    }
  }

  // ---- iç: adımlar ----

  private adimBasla(ad: string, adim: Adim, takip: Takip): IsKaydi {
    takip.adim = adim;
    takip.asama = adim;
    const onceki = this.varOlan(ad);
    const kayit = this.yaz(ad, { ...this.sureAc(gecis(onceki, adim, "suruyor"), adim), durum: takip.durumKoru ? onceki.durum : "calisiyor" });
    this.olay(ad, "adim", `${adim} başlıyor`, adim);
    return kayit;
  }

  private adimBitir(ad: string, adim: Adim, ek: Partial<IsKaydi> = {}, olayHatasiniYut = false, sureSonucu = "bitti"): IsKaydi {
    const kapanan = this.sureKapat(gecis(this.varOlan(ad), adim, "bitti"), (a) => a === adim, sureSonucu);
    const kayit = this.yaz(ad, { ...kapanan.kayit, ...ek });
    if (!olayHatasiniYut) this.olay(ad, "adim", `${adim} bitti`, adim, kapanan.sureMs);
    else {
      try {
        this.olay(ad, "adim", `${adim} bitti`, adim, kapanan.sureMs);
      } catch {
        /* kayıt zaten yazıldı; günlük yazılamadı */
      }
    }
    return kayit;
  }

  /** Adımı hata yapar, durumu verilen son duruma çeker (süren adım yoksa yalnız durum). */
  private adimiSonlandir(ad: string, adim: Adim, durum: IsKaydi["durum"], ileti: string): IsKaydi {
    const kayit = this.varOlan(ad);
    const k = kayit.adimlar[adim] === "suruyor" ? gecis(kayit, adim, "hata") : kayit;
    const kapanan = this.sureKapat(k, (a) => a === adim, "hata");
    const yeni = this.yaz(ad, { ...kapanan.kayit, durum, hata: { adim, ileti } });
    this.olay(ad, "durum", kisalt(ileti), undefined, kapanan.sureMs);
    return yeni;
  }

  /**
   * Ajanı bütünlük kapısı içinde çalıştırır; sunucunun yazdığı tek dosya canlı olay günlüğüdür. Ajan
   * hiçbir yere yazamaz; kurgu taslağını da sunucu koşudan sonra yazar (`kurguAjani`).
   */
  private async ajanCalistir<T>(ad: string, asama: AjanAsamasi, girdi: unknown, sema: z.ZodType<T>, oturum: string | null, sinyal: AbortSignal, kontrolDahil = false) {
    try {
      return await this.ajanKos(ad, asama, girdi, sema, oturum, sinyal, kontrolDahil);
    } catch (h) {
      if (!(h instanceof AjanOturumYokHatasi) || oturum === null) throw h;
      // Kayıtlı oturum yok: alanı boşalt, oturumsuz bir kez daha dene (ikinci hata olduğu gibi yükselir).
      this.yaz(ad, { ...this.varOlan(ad), [asama.startsWith("kurgu") ? "kurgu_oturum" : "oturum"]: null });
      this.olay(ad, "ajan", "kayıtlı ajan oturumu yok: yeni oturumla yeniden deneniyor");
      return this.ajanKos(ad, asama, girdi, sema, null, sinyal, kontrolDahil);
    }
  }

  private async ajanKos<T>(ad: string, asama: AjanAsamasi, girdi: unknown, sema: z.ZodType<T>, oturum: string | null, sinyal: AbortSignal, kontrolDahil = false) {
    const dizin = isYolu(this.b.k, ad);
    const izinli: Izin[] = [{ dosya: path.join(dizin, "olaylar.jsonl") }];
    // Ajanın olay metni (gerçek ajanda model çıktısı) hiçbir yere yazılmaz; yalnız sabit bir canlılık satırı.
    const suzgec = ajanOlaySuzgeci(this.b.saat ?? (() => new Date()), (m) => this.olay(ad, "ajan", m));
    const { sira } = this.b;
    try {
      sira.ajanda(true);
      return await this.b.butunluk.korumali(izinli, () =>
        this.b.ajan.calistir({
          asama,
          girdi,
          sema,
          calismaDizini: dizin,
          okunur: okunurYollar(asama, dizin, { kontrolDahil }),
          oturum,
          sinyal,
          olay: suzgec,
        }),
      );
    } finally {
      const onKosu = sira.ajanda(false);
      if (onKosu !== undefined) await onKosu;
    }
  }

  /**
   * Kurgu ajanının girdisi için kaynaklar: her harfe gerçek `boyut` ({w,h}) ve `olculen_sure` (sn) eklenir;
   * ölçüm altyapı hatasıyla (`AltyapiHatasi`) biterse hata yükselir (ajan çalıştırılmaz); başka beklenmeyen hatada null.
   */
  private olculuKaynaklar(ad: string): Record<string, unknown> {
    const kaynaklar = this.kaynaklariOku(ad);
    const analizOku = kaynakAnaliziOkuyucu(guvenliIsDizini(this.b.k, ad), kaynaklar);
    const olc = this.b.boyutOlcer ?? ffprobeBoyut;
    const dizin = isYolu(this.b.k, ad);
    const sonuc: Record<string, unknown> = {};
    for (const [harf, k] of Object.entries(kaynaklar)) {
      let boyut: { w: number; h: number } | null = null;
      let sure: number | null = null;
      try {
        const dosya = typeof k === "object" && k !== null ? (k as { dosya?: unknown }).dosya : undefined;
        if (typeof dosya === "string" && dosya !== "") {
          const o = olc(path.resolve(dizin, dosya), dizin);
          boyut = { w: o.w, h: o.h };
          sure = typeof o.sure === "number" && Number.isFinite(o.sure) ? o.sure : null;
        }
      } catch (h) {
        // Altyapı sorunu (ffprobe yok/zaman aşımı, bağ, iş dışı yol): kurgu ajanı çalışmadan iş hata olur, sürdürülünce yeniden denenir.
        if (h instanceof AltyapiHatasi) throw h;
        boyut = null;
        sure = null;
      }
      const bilgi: Record<string, unknown> = { ...(typeof k === "object" && k !== null ? k : {}), boyut, olculen_sure: sure === null ? null : Math.round(sure * 100) / 100 };
      delete bilgi.analiz;
      const analiz = analizOku(harf, sure);
      if (analiz !== null) bilgi.analiz = { kotu: analiz.kotu, katman: analiz.katman, kadraj: analiz.kadraj };
      sonuc[harf] = bilgi;
    }
    return sonuc;
  }

  private kaynaklariOku(ad: string): Record<string, unknown> {
    const yol = path.join(isYolu(this.b.k, ad), "kaynaklar.json");
    let ham: unknown;
    try {
      ham = JSON.parse(fs.readFileSync(yol, "utf8"));
    } catch (e) {
      throw new Error(`kaynaklar.json okunamadı: ${(e as Error).message}`);
    }
    if (typeof ham !== "object" || ham === null || Array.isArray(ham)) throw new Error("kaynaklar.json nesne değil");
    return ham as Record<string, unknown>;
  }

  /** Motorun kuyruk kaydı (`dogrulama.json`) içinde TAM bu adayın girdisi; yoksa null. */
  private kuyrukKaydi(kuyrukDizini: string, aday: string): Record<string, unknown> | null {
    let ham: string;
    try {
      ham = fs.readFileSync(path.join(kuyrukDizini, "dogrulama.json"), "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw e;
    }
    const j = z.record(z.string(), z.unknown()).parse(JSON.parse(ham));
    const kayit = Object.hasOwn(j, aday) ? j[aday] : undefined;
    return typeof kayit === "object" && kayit !== null ? (kayit as Record<string, unknown>) : null;
  }

  /** Motor kaydındaki `videolar` dizisinin video kimlikleri (sıralı, tekrarsız); biçim bozuksa null. */
  private videoKumesi(kayit: Record<string, unknown> | null): string[] | null {
    const v = kayit?.videolar;
    if (!Array.isArray(v)) return null;
    const idler: string[] = [];
    for (const x of v) {
      const id = typeof x === "object" && x !== null ? (x as { id?: unknown }).id : undefined;
      if (typeof id !== "string") return null;
      idler.push(id);
    }
    return [...new Set(idler)].sort();
  }

  private kumeEsit(a: string[] | null, b: string[] | undefined): boolean {
    if (a === null || b === undefined) return false;
    const y = [...new Set(b)].sort();
    return y.length > 0 && a.length === y.length && a.every((id, i) => id === y[i]);
  }

  /** Motorun kaydı, kullanıcının tıkladığı kartla aynı video kümesini taşımalıdır (aksi halde: eski kayıt, kurcalanmış kayıt). */
  private kartKumesiDenetle(kayit: IsKaydi, motorKaydi: Record<string, unknown> | null): void {
    if (!this.kumeEsit(this.videoKumesi(motorKaydi), kayit.kart_videolari)) throw new Error(KONU_DEGISTI);
  }

  /**
   * `topla` onaylanan.jsonl'ı okuyup HER eşleşen satırın video adreslerini indirir: o adayın tüm satırları tıklanan
   * kartla aynı kümeyi taşımalı ve her adres kendi kimliğine çözülmelidir.
   */
  private onaylananDenetle(kuyrukDizini: string, kayit: IsKaydi): void {
    let ham: string;
    try {
      ham = fs.readFileSync(path.join(kuyrukDizini, "onaylanan.jsonl"), "utf8");
    } catch {
      throw new Error("onaylanan kayıt okunamadı; konuyu yeniden seç");
    }
    let satir = 0;
    for (const s of ham.split("\n")) {
      if (s.trim() === "") continue;
      let d: Record<string, unknown>;
      try {
        d = z.record(z.string(), z.unknown()).parse(JSON.parse(s));
      } catch {
        continue; // topla.py da bozuk satırda düşer; eşleşmeyen satır karşılaştırmaya katılmaz
      }
      if (d.id !== kayit.aday) continue;
      satir++;
      if (!this.kumeEsit(this.videoKumesi(d), kayit.kart_videolari)) throw new Error(KONU_DEGISTI);
      for (const v of d.videolar as { id: string; url?: unknown }[]) if (videoKimligi(v.url) !== v.id) throw new Error(KONU_DEGISTI);
    }
    if (satir === 0) throw new Error(KONU_DEGISTI);
  }

  private kuyrukOnayliMi(kuyrukDizini: string, aday: string): boolean {
    return this.kuyrukKaydi(kuyrukDizini, aday)?.durum === "onaylandi";
  }

  private konuAciklamasi(kayit: IsKaydi): string {
    return this.b.kesifOku(kayit.kesif)?.konular.find((c) => c.aday === kayit.aday)?.aciklama ?? "";
  }

  /**
   * bin/kontrol.py'nin okuduğu oyun (oyun.py `is_oyunu`): diskteki is.json > oyun; yoksa ya da çözülemiyorsa kayıttaki.
   * `isYaz` sunucu kaydını diskin üstüne yazdığı için ikisi normalde aynıdır; ayrışırsa kontrol'ün gördüğü esastır.
   */
  private kontrolOyunu(ad: string, kayit: IsKaydi): OyunHam {
    try {
      const r = duzDosyaOku(path.join(isYolu(this.b.k, ad), "is.json"));
      if (r.tur === "dosya") {
        const j = JSON.parse(r.bytes.toString("utf8")) as { oyun?: unknown };
        const o = j.oyun;
        if (typeof o === "object" && o !== null && !Array.isArray(o)) {
          oyunBilgisi(o as OyunHam); // geçersizse (boş ad) fırlatır: kayıttaki oyuna düşülür
          return o as OyunHam;
        }
      }
    } catch {
      /* okunamadı ya da geçersiz: kayıttaki oyun */
    }
    return kayit.oyun;
  }

  private taslakMetni(ad: string): MetinCiktisi {
    const t = this.taslakOku(ad);
    if (t === null) throw new Error("metin taslağı yok");
    return t.cikti;
  }

  private oncekiMetinler(ad: string, kayit: IsKaydi): string[] {
    if (kayit.kardes === undefined) return [];
    const grup = kayit.kardes.grup;
    const digerleri = this.adayIsleri(kayit.aday)
      .filter((i) => i.ad !== ad && i.kayit?.kardes?.grup === grup && i.kayit.kurcalandi !== true && !isSiliniyor(this.b.k.isler, i.ad))
      .sort((a, b) => a.kayit!.kardes!.sira - b.kayit!.kardes!.sira);
    const metinler: string[] = [];
    for (const diger of digerleri) {
      try {
        if (gercekYol(isYolu(this.b.k, diger.ad)) !== path.join(this.#islerGercek, diger.ad)) continue;
        const metin = this.onayliMetinOku(diger.ad, false)?.trim();
        if (metin) metinler.push(metin.slice(0, AZAMI_METIN));
      } catch {
        // Önceki metin okunamıyorsa eldeki diğer metinlerle devam et.
      }
      if (metinler.length === 2) break;
    }
    return metinler;
  }

  // ---- iç: koşular ----

  private async hazirlikKosusu(ad: string, sinyal: AbortSignal, takip: Takip): Promise<void> {
    const kontrol = (): void => {
      if (sinyal.aborted) throw iptalHatasi();
    };
    const { motor, k } = this.b;
    let kayit = this.varOlan(ad);
    const { kuyruk_dizini: kuyrukDizini } = await motor.kimlik(kayit.oyun.ad);
    this.kuyrukDizinleri.set(kayit.oyun.ad, kuyrukDizini);
    kontrol();

    if (kayit.adimlar.onay !== "bitti") {
      kayit = this.adimBasla(ad, "onay", takip);
      // Motor çağrısından hemen önce motorun kendi kaydıyla yeniden doğrulanır; kayıt zaten onaylıysa (önceki
      // deneme) da tıklanan kartla aynı olmalıdır.
      this.kilitDenetle();
      const m = this.kuyrukKaydi(kuyrukDizini, kayit.aday);
      this.kartKumesiDenetle(kayit, m);
      if (m?.durum !== "onaylandi") {
        if (m === null || m.durum !== "hazir" || m.tiklanabilir !== true) throw new Error("konu artık onaylanabilir değil");
        await this.b.motor.onayla(kayit.aday);
      }
      kontrol();
      this.adimBitir(ad, "onay");
    }

    kayit = this.varOlan(ad);
    if (kayit.adimlar.topla !== "bitti" && !(await this.toplaKos(ad, kuyrukDizini, sinyal, takip))) return;

    kayit = this.varOlan(ad);
    if (kayit.adimlar.metin !== "bitti") {
      kayit = this.adimBasla(ad, "metin", takip);
      takip.asama = "ajan (metin)";
      const kaynaklar = this.kaynaklariOku(ad);
      const onceki_metinler = this.oncekiMetinler(ad, kayit);
      this.olay(ad, "ajan", "metin için ajan başlıyor");
      const { cikti, oturum } = await this.ajanCalistir(
        ad,
        "metin",
        { oyun: kayit.oyun, tur: kayit.tur, baslik: kayit.baslik, aciklama: this.konuAciklamasi(kayit), kaynaklar, is_dizini: isYolu(k, ad),
          ...(onceki_metinler.length === 0 ? {} : { onceki_metinler }) },
        MetinCiktisiSemasi,
        kayit.oturum,
        sinyal,
      );
      kontrol();
      this.olay(ad, "ajan", "metin için ajan bitti");
      taslakYaz(k, ad, "metin.json", JSON.stringify(cikti, null, 1) + "\n");
      if (cikti.goruntu_yetersiz !== null) {
        kaynaklariSil(k, ad);
        this.yaz(ad, { ...this.varOlan(ad), oturum });
        this.adimiSonlandir(ad, "metin", "goruntu_yetersiz", ajanMetniTemizle(cikti.goruntu_yetersiz.neden));
        return;
      }
      this.adimBitir(ad, "metin", { oturum, asama: "metin_onayi", durum: "bekliyor", hata: null });
      this.olay(ad, "durum", "metin onayı bekleniyor");
    }
  }

  private async toplaKos(ad: string, kuyrukDizini: string, sinyal: AbortSignal, takip: Takip): Promise<boolean> {
    if (sinyal.aborted) throw iptalHatasi();
    const kayit = this.adimBasla(ad, "topla", takip);
    this.kilitDenetle();
    this.onaylananDenetle(kuyrukDizini, kayit);
    await this.b.motor.topla(ad, kayit.aday, sinyal);
    if (sinyal.aborted) throw iptalHatasi();
    this.yaz(ad, this.varOlan(ad));
    const sayi = Object.keys(this.kaynaklariOku(ad)).length;
    if (sayi < 2) {
      kaynaklariSil(this.b.k, ad);
      this.adimiSonlandir(ad, "topla", "goruntu_yetersiz", `yalnız ${sayi} kaynak indirilebildi`);
      return false;
    }
    this.adimBitir(ad, "topla");
    return true;
  }

  private async duzeltKosusu(ad: string, not: string, sinyal: AbortSignal, takip: Takip): Promise<void> {
    const { k } = this.b;
    takip.asama = "ajan (metin düzeltme)";
    const kayit = this.yaz(ad, { ...this.varOlan(ad), durum: "calisiyor" });
    const taslak = this.taslakMetni(ad);
    this.olay(ad, "ajan", "metin düzeltme için ajan başlıyor");
    const { cikti, oturum } = await this.ajanCalistir(ad, "metin_duzelt", { oyun: kayit.oyun, taslak, not }, MetinCiktisiSemasi, kayit.oturum, sinyal);
    if (sinyal.aborted) throw iptalHatasi();
    if (cikti.goruntu_yetersiz !== null) throw new Error(`düzeltme ajanı görüntüyü yetersiz buldu: ${ajanMetniTemizle(cikti.goruntu_yetersiz.neden)}`);
    taslakYaz(k, ad, "metin.json", JSON.stringify(cikti, null, 1) + "\n");
    this.yaz(ad, { ...this.varOlan(ad), durum: "bekliyor", oturum, metin_uyarilari: [], metin_uyarilari_sha: null, hata: null });
    this.olay(ad, "ajan", "metin düzeltme için ajan bitti");
    this.olay(ad, "durum", "metin onayı bekleniyor");
  }

  private async onayKosusu(ad: string, metin: string, uyarilariKabul: boolean, taslakSha: string, sinyal: AbortSignal, takip: Takip): Promise<void> {
    const { k } = this.b;
    takip.asama = "metin onayı";
    const kayit = this.yaz(ad, { ...this.varOlan(ad), durum: "calisiyor" });
    const guncel = this.taslakOku(ad);
    if (guncel === null) throw new Error("metin taslağı yok");
    if (guncel.sha !== taslakSha) {
      // Onaylanan taslak, insanın gördüğünden farklı: hiçbir şey dondurulmaz.
      this.yaz(ad, { ...this.varOlan(ad), durum: "bekliyor", geri_donus_nedeni: "taslak değişti" });
      this.olay(ad, "durum", "taslak değişti: yeniden okunup onaylanmalı");
      return;
    }
    const taslak = guncel.cikti;
    let uyarilar: IsKaydi["metin_uyarilari"] = [];
    const metinSha = createHash("sha256").update(metin, "utf8").digest("hex");
    if (uyarilariKabul && kayit.metin_uyarilari.length > 0 && kayit.metin_uyarilari_sha === metinSha) {
      // Kabul, uyarıların üretildiği tam metin için: yeniden denetim yok (ajan her seferinde aynı sonucu vermeyebilir).
      uyarilar = kayit.metin_uyarilari;
    } else if (metin !== normalles(taslak.metin) || kayit.geri_donus_nedeni !== null) {
      // Taslakla aynı metin yalnız metne dönüş olmamışsa denetimsiz geçer: metneDon sonrası insanın metni "ajan metni" sayılmaz.
      takip.asama = "ajan (metin denetimi)";
      this.olay(ad, "ajan", "metin denetimi için ajan başlıyor");
      const s = await this.ajanCalistir(ad, "metin_denetle", { metin, iddialar: taslak.iddialar }, MetinDenetimiSemasi, null, sinyal); // her zaman yeni oturum; dönen oturum yazar oturumunu ezmez
      if (sinyal.aborted) throw iptalHatasi();
      uyarilar = s.cikti.dayanaksiz;
      this.olay(ad, "ajan", `metin denetimi için ajan bitti: ${uyarilar.length} dayanaksız cümle`);
    }
    takip.asama = "metin onayı";
    // Kabul yalnız insanın gördüğü (kayıtta duran) uyarılar için geçerli; yeni işaretlenen cümle yeniden uyarı üretir.
    const gorulen = new Set(kayit.metin_uyarilari.map((u) => u.cumle));
    if (uyarilar.length > 0 && (!uyarilariKabul || uyarilar.some((u) => !gorulen.has(u.cumle)))) {
      this.yaz(ad, { ...this.varOlan(ad), durum: "bekliyor", metin_uyarilari: uyarilar, metin_uyarilari_sha: metinSha });
      this.olay(ad, "durum", "dayanaksız cümleler var: kullanıcı onayı bekleniyor");
      return;
    }
    if (sinyal.aborted) throw iptalHatasi();
    this.kilitDenetle();
    const sha = metniDondur(k, ad, metin, taslak.iddialar);
    this.yaz(ad, {
      ...this.varOlan(ad),
      asama: "uretim",
      durum: "sirada",
      onayli_metin_sha: sha,
      geri_donus_nedeni: null,
      metin_uyarilari: uyarilar,
      metin_uyarilari_sha: uyarilar.length > 0 ? metinSha : null,
      hata: null,
    }, true);
    this.kilitDenetle();
    // Üretim hemen sıraya alınır; günlük yazımı en iyi çabadır (başarısız olursa iş yarım kalmaz).
    this.kuyrugaAl(ad, "uretim", (s, t, tasinanKontrol) => this.uretimKosusu(ad, s, t, { tasinanKontrol }));
    try {
      this.olay(ad, "durum", "metin onaylandı ve donduruldu; üretim sıraya alındı");
    } catch {
      /* günlük yazılamadı */
    }
  }


  // ---- üretim koşusu ----

  /**
   * Motor çağrısından (ve her dondurma/kurma işleminden) hemen önce, aynı eşzamanlı bölümde çağrılır:
   * sunucu kilidi, onaylı metin ve (istenirse) çekim tablosu yeniden doğrulanır. İhlal `KapiIhlali` fırlatır.
   */
  private uretimKapisi(ad: string, cekimlerDahil: boolean): IsKaydi {
    this.kilitDenetle();
    const kayit = this.varOlan(ad);
    if (kayit.onayli_metin_sha === null) throw new Error("onaylı metin yok");
    onayliMetniDogrula(this.b.k, ad, kayit.onayli_metin_sha);
    if (cekimlerDahil) {
      if (kayit.cekimler_sha === null) throw new Error("çekimler kaydı yok");
      cekimleriDogrula(this.b.k, ad, kayit.cekimler_sha);
    }
    return kayit;
  }

  private taslakJson(ad: string, dosya: string): unknown {
    const ham = taslakDosyasiOku(this.b.k, ad, dosya);
    if (ham === null) throw new Reddedildi(`taslak/${dosya} yok`);
    try {
      return JSON.parse(ham);
    } catch {
      throw new Reddedildi(`taslak/${dosya} geçerli JSON değil`);
    }
  }

  /** Ajanın taslağından gerçek çekim tablosunu (izin listesiyle) ve yayın metnini kurar; çekim kimliğini döner. */
  private taslaktanKur(ad: string, marka?: MarkaDurumu): Pick<IsKaydi, "cekimler_sha" | "muzik_tablo"> {
    const kayit = this.uretimKapisi(ad, false);
    const kurgu = this.taslakJson(ad, "kurgu.json");
    const paket = this.taslakJson(ad, "paket.json");
    const uyarilar: KapiUyarisi[] = [];
    let muzikTablo: IsKaydi["muzik_tablo"] = kayit.muzik_tablo === undefined ? undefined : null;
    const secim = kayit.muzik_secim;
    const sha = cekimleriKur(this.b.k, ad, kayit, kurgu, this.b.sureOlcer, this.b.boyutOlcer, (u) => uyarilar.push(u), undefined, {
      marka,
      muzikTabani: secim?.db === undefined && secim?.ofset === undefined ? undefined : (taban) => { muzikTablo = { taban, bekleyen_sha: null }; },
    });
    paketiKur(this.b.k, ad, paket);
    // Karşılığı kontrol.py/kur.py'de olmayan denetimler ret değil uyarıdır: kare_uyarilari'na (eski ön kapı uyarıları yerine) yazılır.
    const kapi = uyarilar.slice(0, KARE_UYARI_AZAMI).map((u) => ({ zaman: Math.round(u.zaman * 100) / 100, neden: ajanMetniTemizle(KAPI_UYARI_ONEKI + u.neden, KARE_NEDEN_AZAMI) }));
    const diger = this.varOlan(ad).kare_uyarilari.filter((u) => !u.neden.startsWith(KAPI_UYARI_ONEKI));
    this.yaz(ad, { ...this.varOlan(ad), kare_uyarilari: [...diger.slice(0, Math.max(0, KARE_UYARI_AZAMI - kapi.length)), ...kapi] });
    return { cekimler_sha: sha, ...(muzikTablo !== undefined ? { muzik_tablo: muzikTablo } : {}) };
  }

  /** Son bakış/ajan kare uyarıları yazılırken ön kapı uyarıları korunur (toplam en çok 20). */
  private kapiUyarilariylaBirlestir(uyarilar: IsKaydi["kare_uyarilari"], kareler: IsKaydi["kare_uyarilari"], sonBakis: IsKaydi["kare_uyarilari"], ayrilan = 0): IsKaydi["kare_uyarilari"] {
    const azami = KARE_UYARI_AZAMI - sonBakis.length - ayrilan;
    const kapi = uyarilar.filter((u) => u.neden.startsWith(KAPI_UYARI_ONEKI)).slice(0, azami);
    return [...kareler.slice(0, azami - kapi.length), ...sonBakis, ...kapi];
  }

  /**
   * Kurgu ailesinin (kurgu, kurgu_duzelt, kurgu_bak) ortak çağrısı: ajan hiçbir yere yazamaz (kapı); ayrıca
   * insanın onaylayacağı `taslak/metin.json` baytları önceden alınır, değişirse `KapiIhlali` (savunma).
   * Dönen oturum `kurgu_oturum`'a yazılır.
   */
  private async kurguOturumluCalistir<T>(ad: string, asama: AjanAsamasi, girdi: unknown, sema: z.ZodType<T>, oturum: string | null, sinyal: AbortSignal, takip: Takip, kontrolDahil = false, oturumuKaydet = true): Promise<T> {
    const onceki = takip.asama;
    takip.asama = `ajan (${asama})`;
    this.olay(ad, "ajan", `${asama} için ajan başlıyor`);
    const metinYolu = path.join(isYolu(this.b.k, ad), "taslak", "metin.json");
    const metinOnce = duzDosyaOku(metinYolu);
    let sonuc: Awaited<ReturnType<typeof this.ajanCalistir<T>>> | undefined;
    let ajanHatasi: unknown;
    try {
      sonuc = await this.ajanCalistir(ad, asama, girdi, sema, oturum, sinyal, kontrolDahil);
    } catch (h) {
      ajanHatasi = h;
    }
    const metinSonra = duzDosyaOku(metinYolu);
    if (ajanHatasi instanceof KapiIhlali) throw ajanHatasi; // ajanın kendi kapı ihlali, taslak karşılaştırmasından önce
    const ayni =
      (metinOnce.tur === "yok" && metinSonra.tur === "yok") ||
      (metinOnce.tur === "dosya" && metinSonra.tur === "dosya" && metinOnce.bytes.equals(metinSonra.bytes));
    if (!ayni) {
      const tur = metinSonra.tur === "yok" ? "silindi" : metinOnce.tur === "yok" ? "eklendi" : "degisti";
      throw new KapiIhlali([{ yol: `${ad}/taslak/metin.json`, tur }], false, "kurgu ajanı onay taslağına dokundu");
    }
    if (ajanHatasi !== undefined) throw ajanHatasi;
    const { cikti, oturum: yeniOturum } = sonuc!;
    if (sinyal.aborted) throw iptalHatasi();
    takip.asama = onceki;
    this.olay(ad, "ajan", `${asama} için ajan bitti`);
    this.kilitDenetle(); // ajan sürerken kilitlendiyse bundan sonra hiçbir şey çalışmaz
    // Son bakış her zaman yeni oturumla koşar; dönen oturum kurgu ailesinin oturumunu ezmez (girdisi yeterli).
    if (oturumuKaydet) this.yaz(ad, { ...this.varOlan(ad), kurgu_oturum: yeniOturum });
    return cikti;
  }

  private kareleriTemizle(kareler: { zaman: number; neden: string }[], azami = KARE_UYARI_AZAMI): { zaman: number; neden: string }[] {
    return kareler.slice(0, azami).map((c) => ({ zaman: c.zaman, neden: ajanMetniTemizle(c.neden, KARE_NEDEN_AZAMI) }));
  }

  private kalipSec(ad: string, katalog: KalipKatalogu): NonNullable<IsKaydi["kalip"]> {
    const kullanim = { acilis: new Map<string, number>(), ritim: new Map<string, number>(), kart: new Map<string, number>() };
    const ucluKullanimi = new Map<string, number>();
    const anahtar = (secim: NonNullable<IsKaydi["kalip"]>) => JSON.stringify(KALIP_EKSENLERI.map((eksen) => secim[eksen]));
    for (const diger of this.listele(false)) {
      if (diger === ad) continue;
      try {
        const secim = this.oku(diger, false)?.kalip;
        if (secim == null) continue;
        const uclu = anahtar(secim);
        ucluKullanimi.set(uclu, (ucluKullanimi.get(uclu) ?? 0) + 1);
        for (const eksen of KALIP_EKSENLERI) {
          const sayac = kullanim[eksen];
          const kimlik = secim[eksen];
          sayac.set(kimlik, (sayac.get(kimlik) ?? 0) + 1);
        }
      } catch {
        /* okunamayan kayıt atlanır */
      }
    }
    const markaAcilisi = this.b.marka?.().acilis;
    const sabit = katalog.acilis.find((secenek) => secenek.kimlik === markaAcilisi);
    const acilislar = sabit === undefined ? katalog.acilis : [sabit];
    let secim = { acilis: acilislar[0]!.kimlik, ritim: katalog.ritim[0]!.kimlik, kart: katalog.kart[0]!.kimlik };
    let enAzUclu = Infinity;
    let enAzEksenToplami = Infinity;
    for (const acilis of acilislar) {
      for (const ritim of katalog.ritim) {
        for (const kart of katalog.kart) {
          const aday = { acilis: acilis.kimlik, ritim: ritim.kimlik, kart: kart.kimlik };
          const adet = ucluKullanimi.get(anahtar(aday)) ?? 0;
          const eksenToplami = KALIP_EKSENLERI.reduce((toplam, eksen) => toplam + (kullanim[eksen].get(aday[eksen]) ?? 0), 0);
          if (adet < enAzUclu || (adet === enAzUclu && eksenToplami < enAzEksenToplami)) {
            secim = aday;
            enAzUclu = adet;
            enAzEksenToplami = eksenToplami;
          }
        }
      }
    }
    return secim;
  }

  private kalipTalimatlari(katalog: KalipKatalogu | null, secim: IsKaydi["kalip"]) {
    if (katalog === null || secim == null) return undefined;
    const acilis = katalog.acilis.find((e) => e.kimlik === secim.acilis);
    const ritim = katalog.ritim.find((e) => e.kimlik === secim.ritim);
    const kart = katalog.kart.find((e) => e.kimlik === secim.kart);
    return acilis && ritim && kart ? { acilis, ritim, kart } : undefined;
  }

  /** Kurgu ajanı bir tur çalışır: oturum ve (temizlenmiş) kare uyarıları kayda yazılır. */
  private async kurguAjani(
    ad: string,
    asama: "kurgu" | "kurgu_duzelt",
    girdi: unknown,
    sinyal: AbortSignal,
    takip: Takip,
    kontrolDahil = false,
    /** Taslak yazıldıktan sonra kayıt güncellemesi: taslak işareti ile AYNI yazımda uygulanır (araya çökme giremez). */
    sonrasi?: (k: IsKaydi) => IsKaydi,
  ): Promise<KurguCiktisi> {
    // Yeni ajan koşusu başlıyor: diskteki önceki taslak artık "hazır" sayılmaz.
    if (this.varOlan(ad).taslak_hazir === true) this.yaz(ad, { ...this.varOlan(ad), taslak_hazir: false });
    const kayit = this.varOlan(ad);
    const katalog = kalipKataloguOku(this.b.k.depo);
    let secim = kayit.kalip;
    if (katalog !== null && secim == null) {
      secim = this.kalipSec(ad, katalog);
      this.yaz(ad, { ...kayit, kalip: secim });
    }
    const oturum = asama === "kurgu" ? null : (kayit.kurgu_oturum ?? null);
    // Kaynak boyutu ve süresi her kurgu girdisinde (üç düzeltme çağrısı dahil) gerçek ölçümle verilir.
    girdi = { ...(girdi as Record<string, unknown>), kaynaklar: this.olculuKaynaklar(ad) };
    const kalip = this.kalipTalimatlari(katalog, secim);
    if (kalip) girdi = { ...(girdi as Record<string, unknown>), kalip };
    // Onaylı metin her düzeltme girdisinde de verilir: oturum yeniden kurulsa da ajan metni kaybetmez.
    if (asama === "kurgu_duzelt") {
      girdi = { ...(girdi as Record<string, unknown>), oyun: this.varOlan(ad).oyun }; // kısa ad bandın yarısıdır; istemdeki `girdi.oyun`
      const metin = fs.readFileSync(path.join(isYolu(this.b.k, ad), "onay", "metin.txt"), "utf8");
      girdi = { ...(girdi as Record<string, unknown>), metin };
    }
    const cikti = await this.kurguOturumluCalistir(ad, asama, girdi, KurguCiktisiSemasi, oturum, sinyal, takip, kontrolDahil);
    // Tek taslak yazım yeri: ajan bitti, kapı kapandı. metin_degismeli doluysa yazılmaz (metneDon izler).
    if (cikti.metin_degismeli === null) {
      taslakYaz(this.b.k, ad, "kurgu.json", JSON.stringify(cikti.kurgu, null, 1) + "\n");
      taslakYaz(this.b.k, ad, "paket.json", JSON.stringify(cikti.paket, null, 1) + "\n");
    }
    const yeni: IsKaydi = { ...this.varOlan(ad), kare_uyarilari: this.kareleriTemizle(cikti.emin_olunmayan_kareler), taslak_hazir: cikti.metin_degismeli === null };
    this.yaz(ad, sonrasi !== undefined ? sonrasi(yeni) : yeni);
    return cikti;
  }

  /** Render kontrolden geçti: kurgu oturumu kontrol görüntülerine son bir kez bakar. */
  private async kurguBak(ad: string, rapor: string, sinyal: AbortSignal, takip: Takip): Promise<KurguBakisi> {
    const kayit = this.varOlan(ad);
    const metin = fs.readFileSync(path.join(isYolu(this.b.k, ad), "onay", "metin.txt"), "utf8");
    const girdi = { oyun: kayit.oyun, baslik: kayit.baslik, metin, kontrol_raporu: rapor.slice(0, RAPOR_AZAMI) };
    return this.kurguOturumluCalistir(ad, "kurgu_bak", girdi, KurguBakisiSemasi, null, sinyal, takip, false, false);
  }

  private gecenDizini(ad: string): string {
    const ara = path.join(this.taslakIsDizini(ad), "ara");
    taslakDizininiDenetle(ara);
    return path.join(ara, "gecen");
  }

  private gecenSurumuSil(ad: string): void {
    try {
      fs.rmSync(this.gecenDizini(ad), { recursive: true, force: true });
    } catch {
      // Kayıt yedeğe işaret etmiyorsa artığı üretim temizliği kaldırır.
    }
  }

  private gecenSurumuSakla(ad: string, kayit: IsKaydi, neden: string, kareler: IsKaydi["kare_uyarilari"]): NonNullable<IsKaydi["gecen_surum"]> | null {
    const tablo = donmusTabloOku(this.b.k, ad, kayit);
    if (tablo === null || typeof tablo.ayar.cikti !== "string") return null;
    try {
      const yedek = this.gecenDizini(ad);
      const dizin = this.taslakIsDizini(ad);
      fs.rmSync(yedek, { recursive: true, force: true });
      const dosyalar = ["cekimler.json", ...GECEN_DOSYALARI, tablo.ayar.cikti, ...fs.globSync(GECEN_EKLERI, { cwd: dizin })];
      for (const yol of dosyalar) {
        const kaynak = gecenDosyaYolu(dizin, yol);
        const hedef = gecenDosyaYolu(yedek, yol);
        fs.mkdirSync(path.dirname(hedef), { recursive: true });
        duzDosyayiKopyala(kaynak, hedef);
      }
      // Geri dönüş notu için yer ayır; geri koyarken saklanan kapı uyarıları kesilmesin.
      const kare_uyarilari = this.kapiUyarilariylaBirlestir(kayit.kare_uyarilari, kareler, [], 1);
      return { cekimler_sha: tablo.sha, muzik_tablo: kayit.muzik_tablo, neden, kare_uyarilari };
    } catch {
      this.gecenSurumuSil(ad);
      return null;
    }
  }

  private gecenSurumuGeriAl(ad: string, kayit: IsKaydi, gecen: NonNullable<IsKaydi["gecen_surum"]>): boolean {
    try {
      // Dosyalar ile kayıt farklı yazımlarda değişir. Sürdür, arada kesilirse geri yüklemeyi tamamlar.
      if (kayit.bakis_turu !== "geri_aliniyor") this.yaz(ad, { ...kayit, bakis_turu: "geri_aliniyor" }, true);
      const yedek = this.gecenDizini(ad);
      taslakDizininiDenetle(yedek);
      const tablo = donmusTabloOku({ ...this.b.k, isler: path.dirname(yedek) }, path.basename(yedek), gecen);
      if (tablo === null || typeof tablo.ayar.cikti !== "string") throw new Error("yedek çekim tablosu doğrulanamadı");

      const dizin = this.taslakIsDizini(ad);
      const ekler = new Set(fs.globSync(GECEN_EKLERI, { cwd: yedek }));
      const dosyayiGeriKoy = (yol: string) => {
        const kaynak = gecenDosyaYolu(yedek, yol);
        const hedef = gecenDosyaYolu(dizin, yol);
        const gecici = `${hedef}.${randomUUID()}.tmp`;
        fs.mkdirSync(path.dirname(hedef), { recursive: true });
        try {
          duzDosyayiKopyala(kaynak, gecici);
          fs.renameSync(gecici, hedef);
        } finally {
          fs.rmSync(gecici, { force: true });
        }
      };
      for (const yol of [...GECEN_DOSYALARI, tablo.ayar.cikti, ...ekler]) dosyayiGeriKoy(yol);
      for (const yol of fs.globSync(GECEN_EKLERI, { cwd: dizin })) {
        if (!ekler.has(yol)) fs.rmSync(gecenDosyaYolu(dizin, yol), { force: true });
      }
      // Canlı tablo, diğer dosyalar ve temizlik tamamlanınca yer değiştirir.
      dosyayiGeriKoy("cekimler.json");
      cekimleriDogrula(this.b.k, ad, gecen.cekimler_sha);
    } catch (h) {
      const neden = h instanceof Error ? ajanMetniTemizle(h.message) : "bilinmeyen hata";
      this.adimiSonlandir(ad, "kontrol", "hata", `geçen sürüm geri konamadı: ${neden}`);
      return false;
    }

    const neden = ajanMetniTemizle("son bakışın önerisi uygulanamadı (yeni kurgu kontrolden geçmedi); kontrolden geçen önceki sürüm paketlendi. Öneri: " + gecen.neden, KARE_NEDEN_AZAMI);
    const oncekiUyarilar = gecen.kare_uyarilari ?? [];
    const kareler = oncekiUyarilar.filter((u) => !u.neden.startsWith(KAPI_UYARI_ONEKI));
    const kare_uyarilari = this.kapiUyarilariylaBirlestir(oncekiUyarilar, kareler, [{ zaman: 0, neden }]);
    this.adimBitir(ad, "kontrol", { cekimler_sha: gecen.cekimler_sha, muzik_tablo: gecen.muzik_tablo, gecen_surum: null, bakis_turu: "kullanildi", kare_uyarilari });
    this.gecenSurumuSil(ad);
    return true;
  }

  /** `kurgu_duzelt` turu; ajan metnin değişmesini isterse iş metne döner ve `null` gelir. */
  private async duzeltTuru(ad: string, girdi: unknown, tur: number, sinyal: AbortSignal, takip: Takip): Promise<KurguCiktisi | null> {
    // Ajan süresi kurgu kaydına yazılır: kontrol kaydı kapanır ("tekrar"), kurgu kaydı açılır; adım durumları değişmez.
    const anahtar = `${ad}:kurgu`;
    this.ajanSureleri.add(anahtar);
    let cikti: KurguCiktisi;
    try {
      this.yaz(ad, this.sureAc(this.sureKapat(this.varOlan(ad), (a) => a === "kontrol", "tekrar").kayit, "kurgu"), false, false);
      // Tur, taslak işaretiyle aynı yazımda harcanır; kurgu adımı da aynı yazımda sıfırlanır (render'a geçilmesi için).
      cikti = await this.kurguAjani(ad, "kurgu_duzelt", girdi, sinyal, takip, true, (k) => ({ ...sifirla(k, ["kurgu"]), kontrol_turu: tur + 1 }));
    } catch (h) {
      this.ajanSureleri.delete(anahtar);
      this.sureyiKapat(ad, "kurgu", h instanceof Error && h.name === "AbortError" ? "iptal" : "hata");
      throw h;
    }
    this.ajanSureleri.delete(anahtar);
    this.sureyiKapat(ad, "kurgu", "bitti");
    if (cikti.metin_degismeli !== null) {
      this.metneDon(ad, cikti.metin_degismeli.neden);
      return null;
    }
    return cikti;
  }

  /** Dondurulmuş onaylı metin (sha doğrulanmış) taslak/metin.json'a geri yazılır: insanın onayladığı metin metne dönüşte kaybolmaz. İddialar kalır. */
  private taslagiOnayliMetneCek(ad: string): void {
    const onayli = this.onayliMetinOku(ad);
    if (onayli === null) return; // doğrulanamayan metin taslağa yazılmaz
    let t: ReturnType<IsAkisi["taslakOku"]>;
    try {
      t = this.taslakOku(ad);
    } catch {
      return;
    }
    if (t === null) return;
    const metin = normalles(onayli);
    if (t.cikti.metin === metin) return;
    taslakYaz(this.b.k, ad, "metin.json", JSON.stringify({ ...t.cikti, metin }, null, 1) + "\n");
  }

  /** Kurgu ajanı metnin değişmesi gerektiğini söyledi: iş metin onayına döner, eski dondurulmuş dosyalara artık güvenilmez. */
  private metneDon(ad: string, neden: string, olayIletisi = "kurgu metnin değişmesini istedi: metin onayı bekleniyor"): void {
    this.taslagiOnayliMetneCek(ad); // sha sıfırlanmadan ÖNCE: onaylı metin doğrulanabilir
    const kayit = this.varOlan(ad);
    const ek = kayit.gecen_surum != null ? " (kontrolden geçen önceki sürüm bırakıldı)" : "";
    const temizNeden = ajanMetniTemizle(neden, NEDEN_AZAMI - ek.length) || "kurgu ajanı metnin değişmesini istedi";
    const yeni = sifirla(
      {
        ...kayit,
        asama: "metin_onayi",
        durum: "bekliyor",
        geri_donus_nedeni: temizNeden + ek,
        onayli_metin_sha: null,
        cekimler_sha: null,
        kurgu_oturum: null,
        kontrol_turu: 0,
        on_kapi_turu: 0,
        son_red: null,
        bakis: null,
        ...(kayit.gecen_surum !== undefined ? { gecen_surum: null } : {}),
        ...(kayit.bakis_turu !== undefined ? { bakis_turu: null } : {}),
        taslak_hazir: false,
        tukendi: false,
        kare_uyarilari: [],
        hata: null,
      },
      ["seslendir"],
    );
    this.yaz(ad, yeni);
    if (kayit.gecen_surum != null) this.gecenSurumuSil(ad);
    this.olay(ad, "durum", olayIletisi);
  }

  private eskiRapor(ad: string): string | null {
    try {
      return fs.readFileSync(path.join(isYolu(this.b.k, ad), "KONTROL.md"), "utf8").slice(0, RAPOR_AZAMI);
    } catch {
      return null;
    }
  }

  /** `islenen.jsonl`'a (JSON Lines) bu işin satırını atomik ekler; aynı aday zaten incelemedeyse ikinci satır eklenmez. */
  private islenenEkle(ad: string): void {
    const kayit = this.varOlan(ad);
    const kaynaklar = this.kaynaklariOku(ad);
    const idler: string[] = [];
    for (const v of Object.values(kaynaklar)) {
      const id = videoKimligi((v as { url?: unknown } | null)?.url);
      if (id !== null && !idler.includes(id)) idler.push(id);
    }
    const konu = kayit.aday.includes("--") ? kayit.aday.slice(kayit.aday.indexOf("--") + 2) : kayit.aday;
    const satir = { video_idler: idler, anahtar: konu.split("-").filter((x) => x !== ""), oyun: kayit.oyun.ad, aday: kayit.aday, durum: "inceleme" };
    let mevcut = "";
    try {
      mevcut = fs.readFileSync(this.b.k.islenen, "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
    for (const s of mevcut.split("\n")) {
      if (s.trim() === "") continue;
      try {
        const d = JSON.parse(s) as { aday?: unknown; oyun?: unknown; durum?: unknown };
        if (d.aday === satir.aday && d.oyun === satir.oyun && d.durum === "inceleme") return; // önceki denemede eklenmiş
      } catch {
        /* bozuk satır karşılaştırmaya katılmaz */
      }
    }
    const govde = mevcut === "" || mevcut.endsWith("\n") ? mevcut : mevcut + "\n";
    const gecici = `${this.b.k.islenen}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.writeFileSync(gecici, govde + JSON.stringify(satir) + "\n");
      fs.renameSync(gecici, this.b.k.islenen);
    } catch (e) {
      fs.rmSync(gecici, { force: true });
      throw e;
    }
  }

  /** Anlatımın ham süresi (sn, yuvarlanmaz); ölçülemezse null (denetim atlanır, kontrol aşaması zaten ölçer). */
  private anlatimSuresi(ad: string): number | null {
    try {
      const sn = (this.b.sureOlcer ?? ffprobeSure)(path.join(isYolu(this.b.k, ad), "ses", "anlatim.wav"));
      return Number.isFinite(sn) ? sn : null;
    } catch {
      return null;
    }
  }

  /** Anlatım 59 sn'yi aşıyorsa metne döner ve true; ölçülemezse false. */
  private anlatimAsildi(ad: string): boolean {
    const sn = this.anlatimSuresi(ad);
    if (sn === null || !(sn > AZAMI_ANLATIM_SN)) return false;
    const yuvarlak = Math.round(sn * 10) / 10;
    const gosterim = yuvarlak > AZAMI_ANLATIM_SN ? yuvarlak : Math.round(sn * 100) / 100;
    this.metneDon(ad, `anlatım ${gosterim} sn; ${AZAMI_ANLATIM_SN} sn'yi aşıyor: metni kısalt`, "anlatım süresi aşıldı: metin onayı bekleniyor");
    return true;
  }

  /**
   * Kontrol komutu: rapor üretmeden çökerse (MotorHatasi) ya da çıkış 0 olduğu halde rapor boşsa render güvenilmez sayılır;
   * `kur` sıfırlanır ki sürdürme yeniden render etsin (kendiliğinden döngü yok: yalnız insan sürdürünce).
   */
  private async kontrolKos(ad: string, sinyal: AbortSignal): Promise<KontrolSonucu> {
    const sifirlaVeFirlat = (h: unknown): never => {
      // kontrol kaydı açık kalır (tutarlama kapalı): koşu hatası ('basarisiz') onu "hata" olarak, süresiyle kapatır.
      this.yaz(ad, sifirla(this.varOlan(ad), ["kur"]), false, false);
      throw h;
    };
    let sonuc: KontrolSonucu;
    const bildir = this.canliMotor(ad, "kontrol");
    const baslangic = Date.parse(this.simdi());
    // Gerçek kontrol komutu rapora kadar sessiz kalabilir. Ölçülmüş geçmiş süre varsa geçici tahmin ver.
    const tahmin = this.kontrolSureTahmini();
    const zamanlayici = tahmin === undefined || tahmin <= 0 ? undefined : setInterval(() => {
      if (sinyal.aborted) return;
      const gecen = Date.parse(this.simdi()) - baslangic;
      if (gecen >= tahmin) clearInterval(zamanlayici);
      bildir({ cesit: "ilerleme", yuzde: gecen >= 0 && gecen < tahmin ? gecen * 100 / tahmin : null });
    }, 1000);
    zamanlayici?.unref();
    try {
      bildir({ cesit: "ilerleme", yuzde: 0 });
      sonuc = await this.b.motor.kontrol(ad, sinyal, (bildirim) => {
        if (bildirim.cesit === "ilerleme") {
          clearInterval(zamanlayici);
          bildir(bildirim);
        }
      });
    } catch (h) {
      if (h instanceof MotorHatasi) return sifirlaVeFirlat(h);
      throw h;
    } finally {
      clearInterval(zamanlayici);
    }
    if (sonuc.rapor.trim() === "") return sifirlaVeFirlat(new MotorHatasi("kontrol", 0, ["kontrol raporu üretmedi"], "kontrol raporu boş"));
    return sonuc;
  }

  private kontrolSureTahmini(): number | undefined {
    try {
      const kayitlar = isListele(this.sureKoku).flatMap((ad) => {
        try {
          const kayit = isOku(this.sureKoku, ad);
          return kayit === null ? [] : [kayit];
        } catch {
          return [];
        }
      });
      return surelerOlustur(null, kayitlar).tahmin.find((t) => t.adim === "kontrol")?.ortanca_ms;
    } catch {
      return undefined;
    }
  }

  /** Yarım yazımda eski veya sunucunun önceden kaydettiği yeni tablo kabul edilir. */
  private muzikTablosunuToparla(ad: string, kayit: IsKaydi): void {
    const tablo = kayit.muzik_tablo;
    if (tablo?.bekleyen_sha == null) return;
    const sha = donmusTabloOku(this.b.k, ad, { cekimler_sha: tablo.bekleyen_sha }) === null ? kayit.cekimler_sha : tablo.bekleyen_sha;
    if (sha === null) throw new AltyapiHatasi("çekim tablosu kaydı yok");
    cekimleriDogrula(this.b.k, ad, sha);
    this.yaz(ad, { ...kayit, cekimler_sha: sha, muzik_tablo: { ...tablo, bekleyen_sha: null } });
  }

  private muzikTablosunuGuncelle(ad: string, kayit: IsKaydi): Partial<IsKaydi> {
    const { uyari, degisiklik } = cekimMuziginiHazirla(this.b.k, ad, kayit, this.b.sureOlcer);
    const eskiUyari = KAPI_UYARI_ONEKI + "ayar.muzik.ofset ";
    const diger = kayit.kare_uyarilari.filter((u) => !u.neden.startsWith(eskiUyari));
    const kare_uyarilari = uyari === null ? diger : [{ zaman: 0, neden: ajanMetniTemizle(KAPI_UYARI_ONEKI + uyari, KARE_NEDEN_AZAMI) }, ...diger].slice(0, KARE_UYARI_AZAMI);
    if (degisiklik === null) return { kare_uyarilari };
    const { sha, taban, yaz } = degisiklik;
    this.yaz(ad, { ...kayit, muzik_tablo: { taban, bekleyen_sha: sha } });
    yaz();
    return { cekimler_sha: sha, muzik_tablo: { taban, bekleyen_sha: null }, kare_uyarilari };
  }

  private async muzikKos(ad: string, sinyal: AbortSignal, takip: Takip, yenile = false): Promise<void> {
    const { k, motor } = this.b;
    for (;;) {
      if (sinyal.aborted) throw iptalHatasi();
      this.adimBasla(ad, "muzik", takip);
      const onceki = this.uretimKapisi(ad, false);
      const dizin = this.taslakIsDizini(ad);
      if (gercekYol(path.join(dizin, "ses")) !== path.join(this.#islerGercek, ad, "ses")) throw new Reddedildi("iş ses dizini reddedildi");
      const tabloVar = onceki.adimlar.kurgu === "bitti";
      if (tabloVar) this.muzikTablosunuToparla(ad, onceki);
      const kayit = this.uretimKapisi(ad, tabloVar);
      const secim = kayit.muzik_secim;
      try {
        if (secim?.kimlik != null || yenile || (secim?.kimlik === null && muzikBilgisiOku(k, ad)?.gecici === false)) {
          await motor.muzikSec(ad, secim?.kimlik ?? null, sinyal);
        } else {
          await motor.muzikGecici(ad, sinyal);
        }
        const { kimlik } = etkinSfx(kayit.sfx_secim, this.b.marka?.());
        if (!tabloVar && kimlik !== null && this.varOlan(ad).adimlar.muzik === "suruyor") {
          this.uretimKapisi(ad, false);
          taslakDizininiDenetle(path.join(dizin, "ses", "sfx"));
          await motor.sfxKopyala(ad, kimlik, sinyal);
        }
      } catch (h) {
        if (!(h instanceof MotorHatasi) || sinyal.aborted || this.varOlan(ad).adimlar.muzik === "suruyor") throw h;
      }
      // Motor çalışırken yeni bir seçim kabul edildiyse son seçimle aynı adımı tekrarla.
      if (this.varOlan(ad).adimlar.muzik !== "suruyor") {
        yenile = true;
        continue;
      }
      const guncel = this.uretimKapisi(ad, tabloVar);
      const ek = tabloVar ? this.muzikTablosunuGuncelle(ad, guncel) : {};
      this.adimBitir(ad, "muzik", ek);
      return;
    }
  }

  /**
   * Üretim koşusu: ilk bitmeyen adımdan sürer (seslendir ... temizlik). Ücretli `seslendir` bitmişse yeniden
   * çalışmaz. Pakete yalnız kontrolü geçmiş, sunucunun onaylı metinden kurduğu tablo girer.
   */
  private async uretimKosusu(ad: string, sinyal: AbortSignal, takip: Takip, secenek: { onKosu?: OnKosuIlerlemesi; tasinanKontrol?: KontrolSonucu } = {}): Promise<void> {
    const { motor, k } = this.b;
    const { onKosu } = secenek;
    let { tasinanKontrol } = secenek;
    takip.asama = "üretim";
    this.uretimKapisi(ad, false);
    if (ilkBitmeyen(this.varOlan(ad)) !== "temizlik") this.diskDenetle(); // ücretli seslendirmeden ve renderdan önce: sırada beklerken disk dolmuş olabilir (temizlik atlanır)
    this.yaz(ad, { ...this.varOlan(ad), durum: "calisiyor", hata: null });
    try {
      this.olay(ad, "durum", "üretim başlıyor");
    } catch {
      /* günlük yazılamadı */
    }
    let bekleyenKurgu: KurguCiktisi | null = null;
    const ilk = ADIMLAR.indexOf("seslendir");

    for (;;) {
      if (sinyal.aborted) throw iptalHatasi();
      const adim = ilkBitmeyen(this.varOlan(ad));
      if (onKosu !== undefined && (adim === null || !ON_KOSU_URETIM_ADIMLARI.has(adim))) return;
      if (adim === null) {
        if (this.varOlan(ad).asama !== "bitti") this.yaz(ad, { ...this.varOlan(ad), asama: "bitti", durum: "bitti", hata: null });
        return;
      }
      if (ADIMLAR.indexOf(adim) < ilk) throw new Error(`üretimden önceki adım bitmemiş: ${adim}`);

      switch (adim) {
        case "seslendir": {
          this.adimBasla(ad, adim, takip);
          const kayit = this.uretimKapisi(ad, false);
          if (kayit.muzik_secim?.kimlik != null) {
            // Bir parça seçildikten sonra kitaplıktan silinmiş olabilir. Ücretli adıma girmeden yeniden doğrula.
            const { ogeler } = await motor.muzikListe();
            const kimlik = this.uretimKapisi(ad, false).muzik_secim?.kimlik;
            if (kimlik != null && !ogeler.some((o) => o.kimlik === kimlik && o.tur === "muzik")) {
              throw new Reddedildi("seçilebilir müzik bulunamadı");
            }
          }
          await motor.seslendir(ad, sinyal);
          this.adimBitir(ad, adim);
          break;
        }
        case "sik":
        case "zaman": {
          this.adimBasla(ad, adim, takip);
          this.uretimKapisi(ad, false);
          if (adim === "sik") await motor.sik(ad, sinyal);
          else await motor.zaman(ad, sinyal);
          if (adim === "sik") {
            await this.anlatimZarfiniKaydet(ad, onKosu !== undefined);
            // Anlatım 59 sn'yi aşıyorsa kurguya (ajan + render) geçmeden metne dönülür. Ham süre, adım bitmeden ÖNCE
            // ölçülür ve yuvarlanmadan karşılaştırılır (59,04 sn 59,0'a yuvarlanıp geçmesin; ölçüm ile bitiş arasında çökme aralığı kalmasın).
            if (this.anlatimAsildi(ad)) return;
          }
          this.adimBitir(ad, adim);
          break;
        }
        case "muzik": {
          await this.muzikKos(ad, sinyal, takip);
          break;
        }
        case "kurgu": {
          // sik bitti ile bu noktaya gelen koşu arasında çökme olmuş olabilir: 59 sn denetimi kurgu girişinde yinelenir.
          if (this.anlatimAsildi(ad)) return;
          this.adimBasla(ad, adim, takip);
          this.uretimKapisi(ad, false);
          this.yaz(ad, { ...this.varOlan(ad), cekimler_sha: null });
          // null: taslak diskte hazır (önceki koşudan) ya da ajan hâlâ çalıştırılacak; ikincisinde aşağıda ajan koşar.
          let cikti: KurguCiktisi | null = bekleyenKurgu;
          bekleyenKurgu = null;
          let ajanKostu = false; // bu adımda ajan koştu mu (ajan süresi kayıtta ayrı: düzeltme turunda ya da önceki koşuda)
          if (cikti === null && this.varOlan(ad).taslak_hazir !== true) {
            const kayit = this.varOlan(ad);
            const red = kayit.son_red === null || kayit.son_red === undefined ? null : ajanMetniTemizle(kayit.son_red, SON_RED_AZAMI);
            const bakis = kayit.bakis === null || kayit.bakis === undefined ? null : ajanMetniTemizle(kayit.bakis, BAKIS_AZAMI);
            // Düzeltme girdisi: red > bakis > son rapor. Üçü de yoksa ajana boş girdi gönderilmez; kurgu yeniden.
            const rapor = kayit.kontrol_turu !== 0 && red === null && bakis === null ? this.eskiRapor(ad) : null;
            if (red !== null || bakis !== null || rapor !== null) {
              const girdi = red === null && bakis !== null ? { rapor: null, red: null, bakis } : { rapor, red };
              // red/bakis ile sürdürülen düzeltme bir tur sayılır (rapor yolu hariç: o tur duzeltTuru'nda zaten harcanmıştı).
              const tur = kayit.kontrol_turu;
              const kapiTuru = kayit.on_kapi_turu ?? 0;
              // red (ön kapı reddi) kapı sayacını, bakış kontrol turunu harcar.
              const sayac = (kk: IsKaydi): IsKaydi => (red !== null ? { ...kk, on_kapi_turu: kapiTuru + 1 } : { ...kk, kontrol_turu: tur + 1 });
              ajanKostu = true;
              cikti = await this.kurguAjani(ad, "kurgu_duzelt", girdi, sinyal, takip, red === null, rapor === null ? sayac : undefined);
            } else {
              const metin = fs.readFileSync(path.join(isYolu(k, ad), "onay", "metin.txt"), "utf8");
              const girdi = { oyun: kayit.oyun, tur: kayit.tur, baslik: kayit.baslik, metin, kaynaklar: this.kaynaklariOku(ad), is_dizini: isYolu(k, ad) };
              ajanKostu = true;
              cikti = await this.kurguAjani(ad, "kurgu", girdi, sinyal, takip);
            }
          }
          let tablo: Pick<IsKaydi, "cekimler_sha" | "muzik_tablo">;
          for (;;) {
            if (cikti !== null && cikti.metin_degismeli !== null) {
              this.metneDon(ad, cikti.metin_degismeli.neden);
              return;
            }
            // Ajan çalışırken gelen seçim, tablo ve süre uyarısı hesaplanmadan önce sese uygulanır.
            while (this.varOlan(ad).adimlar.muzik !== "bitti") await this.muzikKos(ad, sinyal, takip, true);
            takip.adim = "kurgu";
            takip.asama = "kurgu";
            const marka = this.b.marka?.();
            const { kimlik } = etkinSfx(this.varOlan(ad).sfx_secim, marka);
            if (kimlik !== null && sfxDosyasi(k, ad, kimlik) === null) {
              // Müzik adımından sonra değişen marka ya da eski bir sürdürme kaydı.
              this.uretimKapisi(ad, false);
              await motor.sfxKopyala(ad, kimlik, sinyal);
              if (sfxDosyasi(k, ad, kimlik) === null) throw new AltyapiHatasi("SFX dosyası kopyalanamadı");
              continue;
            }
            try {
              tablo = this.taslaktanKur(ad, marka);
              break;
            } catch (h) {
              if (!(h instanceof Reddedildi)) throw h;
              // Reddedilen taslak bir tur sayılır; neden ajana düzeltme girdisi olur.
              const kayit = this.varOlan(ad);
              // Ön kapı retleri ayrı sayaçtadır (kontrol turu bütçesini yemez).
              const kapiTuru = kayit.on_kapi_turu ?? 0;
              if (kapiTuru + 1 >= AZAMI_ON_KAPI_TURU) {
                this.adimiSonlandir(ad, "kurgu", "hata", `kurgu taslağı kabul edilmedi (${AZAMI_ON_KAPI_TURU} tur): ${ajanMetniTemizle(h.message)}`);
                this.yaz(ad, { ...this.varOlan(ad), tukendi: true });
                return;
              }
              const red = ajanMetniTemizle(h.message, SON_RED_AZAMI);
              // Reddedilen taslak artık hazır sayılmaz ve neden kalıcıdır: ajan çökse de sürdürmede kaybolmaz.
              this.yaz(ad, { ...kayit, son_red: red, bakis: null, taslak_hazir: false });
              // Tur, ajan döndükten sonra harcanır (iptal/çökme tur yemez); taslak işaretiyle aynı yazımda.
              ajanKostu = true;
              cikti = await this.kurguAjani(ad, "kurgu_duzelt", { rapor: null, red }, sinyal, takip, false, (kk) => ({ ...kk, on_kapi_turu: kapiTuru + 1 }));
            }
          }
          // Ajansız (taslaktan kurulan) kurgu kaydı "taslaktan" kapanır: süre tahminine girmez.
          this.adimBitir(ad, adim, { ...tablo, son_red: null, bakis: null, taslak_hazir: false, on_kapi_turu: 0 }, false, ajanKostu ? "bitti" : "taslaktan");
          break;
        }
        case "kur": {
          this.adimBasla(ad, adim, takip);
          this.uretimKapisi(ad, true);
          await motor.kur(ad, sinyal, this.canliMotor(ad, "kur"));
          if (this.varOlan(ad).adimlar.kur === "suruyor") this.adimBitir(ad, adim);
          break;
        }
        case "kontrol": {
          if (onKosu !== undefined && this.varOlan(ad).bakis_turu === "geri_aliniyor") return;
          const aktarilan = tasinanKontrol;
          tasinanKontrol = undefined;
          const onceki = aktarilan === undefined ? this.adimBasla(ad, adim, takip) : this.varOlan(ad);
          takip.adim = adim;
          takip.asama = adim;
          if (onceki.gecen_surum != null && onceki.bakis_turu === "geri_aliniyor") {
            this.uretimKapisi(ad, false);
            if (!this.gecenSurumuGeriAl(ad, onceki, onceki.gecen_surum)) return;
            break;
          }
          this.uretimKapisi(ad, true);
          const sonuc = aktarilan ?? await this.kontrolKos(ad, sinyal);
          if (onKosu !== undefined) {
            // Motor süresi burada sabitlenir; adımın sonucu asıl koşuda belirlenir.
            this.yaz(ad, this.sureKapat(this.varOlan(ad), (a) => a === adim, "suruyor").kayit);
            onKosu.kontrol = sonuc;
            onKosu.ilerledi = true;
            return;
          }
          const kayit = this.varOlan(ad);
          if (sonuc.gecti) {
            if (kayit.gecen_surum != null) {
              this.yaz(ad, { ...kayit, gecen_surum: null, bakis_turu: "kullanildi" }, true);
              this.gecenSurumuSil(ad);
            }
            // Son bakış başarısızsa (ajan sınırı, bozuk çıktı, kapı ihlali, iptal) kontrol adımı hata olur ve iş hata'ya düşer;
            // paketlenmez. Sürdür kontrolü ve bakışı yeniden dener (kurgu_bak her zaman yeni oturumla koşar).
            const bakis: KurguBakisi = await this.kurguBak(ad, sonuc.rapor, sinyal, takip);
            const guncel = this.varOlan(ad);
            const tur = guncel.kontrol_turu;
            const neden = bakis.sorun === null ? null : ajanMetniTemizle(bakis.sorun.neden, BAKIS_AZAMI);
            const kareler = this.kareleriTemizle(bakis.emin_olunmayan_kareler);
            if (neden !== null && guncel.bakis_turu == null && tur + 1 < AZAMI_KONTROL_TURU) {
              const gecen = this.gecenSurumuSakla(ad, guncel, neden, kareler);
              // Düzeltme turu çökerse sürdürme kontrol/bakışı yeniden koşmadan kurgu'dan başlar ve bu nedeni ajana verir.
              this.yaz(ad, { ...sifirla(guncel, ["kurgu"]), bakis: neden, ...(gecen === null ? {} : { gecen_surum: gecen, bakis_turu: "kullanildi" }) });
              const cikti = await this.duzeltTuru(ad, { rapor: null, red: null, bakis: neden }, tur, sinyal, takip);
              if (cikti === null) return;
              bekleyenKurgu = cikti;
              break;
            }
            const sonBakis = neden === null ? [] : [{ zaman: 0, neden: ajanMetniTemizle("son bakış: " + neden, KARE_NEDEN_AZAMI) }];
            this.adimBitir(ad, adim, { kare_uyarilari: this.kapiUyarilariylaBirlestir(guncel.kare_uyarilari, kareler, sonBakis) });
            break;
          }
          if (kayit.gecen_surum != null) {
            if (!this.gecenSurumuGeriAl(ad, kayit, kayit.gecen_surum)) return;
            break;
          }
          // Yalnız metinden kaynaklanan maddeler (süre, kanca) düştüyse kurgu düzeltmek işe yaramaz: tur harcanmadan metne dön.
          const maddeler = dusenMaddeler(sonuc.rapor);
          if (maddeler.length > 0 && maddeler.every((m) => METIN_MADDELERI.some((d) => d.test(m.madde)))) {
            const ozet = maddeler.map((m) => `${m.madde.replace(/ \(.*$/u, "")}${m.ayrinti !== "" ? `: ${m.ayrinti}` : ""}`).join(" | ");
            this.metneDon(ad, `kontrol yalnız metinden kaynaklanan maddeden düştü (${ozet}): metni düzelt`, "kontrol metin kaynaklı maddeden düştü: metin onayı bekleniyor");
            return;
          }
          if (maddeler.length > 0 && maddeler.every((m) => SES_MADDELERI.some((d) => d.test(m.madde)))) {
            const ayrinti = maddeler.map((m) => m.ayrinti).join(" | ");
            this.adimiSonlandir(ad, "kontrol", "hata", SES_KONTROL_HATASI + ayrinti);
            return;
          }
          if (kayit.kontrol_turu + 1 >= AZAMI_KONTROL_TURU) {
            this.adimiSonlandir(ad, "kontrol", "hata", `kontrol geçmedi (${AZAMI_KONTROL_TURU} tur)`);
            this.yaz(ad, { ...this.varOlan(ad), tukendi: true });
            return;
          }
          const cikti = await this.duzeltTuru(ad, { rapor: sonuc.rapor.slice(0, RAPOR_AZAMI), red: null }, kayit.kontrol_turu, sinyal, takip);
          if (cikti === null) return;
          bekleyenKurgu = cikti;
          break;
        }
        case "paket": {
          this.adimBasla(ad, adim, takip);
          this.uretimKapisi(ad, true);
          const dizin = await motor.paket(ad, sinyal);
          this.adimBitir(ad, adim, { paket: dizin });
          break;
        }
        case "temizlik": {
          this.adimBasla(ad, adim, takip);
          this.kilitDenetle();
          this.islenenEkle(ad);
          const kaynaklariKoru = this.b.diskBosGb() >= KAYNAK_SAKLAMA_GB;
          if (!kaynaklariKoru) kaynaklariSil(k, ad);
          araSil(k, ad, kaynaklariKoru);
          // Kayıt `bitti` yazıldıktan sonra olay günlüğü yazılamazsa kayıt `hata` olmaz.
          this.adimBitir(ad, adim, { asama: "bitti", durum: "bitti", hata: null }, true);
          try {
            this.olay(ad, "motor", kaynaklariKoru ? "kaynaklar ve çekim önbelleği saklandı" : "boş disk alanı 5 GB altında: kaynaklar ve ara dosyalar silindi");
            this.olay(ad, "durum", "iş bitti: paket incelemede");
          } catch {
            /* günlük yazılamadı */
          }
          break;
        }
        default:
          throw new Error(`üretimde beklenmeyen adım: ${adim}`);
      }
      if (onKosu !== undefined) onKosu.ilerledi = true;
    }
  }
}
