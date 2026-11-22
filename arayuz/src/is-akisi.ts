import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { yazilabilirYollar, type Ajan, type AjanAsamasi } from "./ajan.js";
import type { Butunluk } from "./butunluk.js";
import { metniDondur } from "./dondur.js";
import { gecis, isListele, isOku, isYaz, sifirla, taslakOku, taslakYaz } from "./durum.js";
import { Bulunamadi, Cakisma, DiskDolu, GecersizGirdi, KapiIhlali, Kilitli, MotorHatasi, Reddedildi } from "./hatalar.js";
import { kaynaklariSil, type Motor } from "./motor.js";
import { MetinCiktisiSemasi, MetinDenetimiSemasi, type MetinCiktisi } from "./semalar.js";
import { kaydetVeYayinla, type OlayYayini, type Rezervasyon, type Sira } from "./sira.js";
import { ADIMLAR, type Adim, type IsKaydi, type Kesif, type Olay } from "./tipler.js";
import { adGecerli, isYolu, type Kokler } from "./yollar.js";

export type IsAkisiBagimliliklari = {
  k: Kokler;
  motor: Motor;
  ajan: Ajan;
  butunluk: Butunluk;
  sira: Sira;
  rezervasyon: Rezervasyon;
  yayin: OlayYayini;
  diskBosGb: () => number;
  saat?: () => Date;
  /** Keşif kaydını okur (keşif sınıfının `oku`'su enjekte edilir; bu sınıf ona bağımlı değildir). */
  kesifOku: (kimlik: string) => Kesif | null;
  /** Üretim koşusu (Görev 12 gerçeğini verir). Varsayılan: hiçbir şey yapmaz. */
  uretimKosusu?: (ad: string, sinyal: AbortSignal) => Promise<void>;
};

const AZAMI_AD = 64;
const AZAMI_NOT = 500;
const AZAMI_METIN = 3000;
const AZAMI_DISK_GB = 2;
const OLAY_AZAMI = 200;

/** Koşu türü: hazırlık/üretim durdurulunca `durduruldu`; yan koşular (düzelt/denetle) `bekliyor`a döner. */
type Tur = "hazirlik" | "yan" | "uretim";
type Takip = { adim: Adim | null; asama: string };

function iptalHatasi(): Error {
  const e = new Error("iş iptal edildi");
  e.name = "AbortError";
  return e;
}

function kisalt(m: string): string {
  const tek = m.replace(/\s+/gu, " ").trim();
  return tek.length > OLAY_AZAMI ? tek.slice(0, OLAY_AZAMI) + "…" : tek;
}

function normalles(metin: string): string {
  return metin.replace(/\r\n?/g, "\n").trim();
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
  private readonly yazilamayan = new Set<string>();

  constructor(private readonly b: IsAkisiBagimliliklari) {}

  /** Güncel kayıt: bellekteki (henüz yazılmamış olabilir) ya da diskteki; yoksa null. */
  oku(ad: string): IsKaydi | null {
    if (!adGecerli(ad)) throw new GecersizGirdi(`geçersiz iş adı: ${ad}`);
    return this.bellek.get(ad) ?? isOku(this.b.k, ad);
  }

  async konuSec(kesifKimligi: string, aday: string): Promise<IsKaydi> {
    // ---- eşzamanlı bölüm: hiçbir await yok ----
    const kesif = this.b.kesifOku(kesifKimligi);
    if (kesif === null) throw new Bulunamadi(`keşif bulunamadı: ${kesifKimligi}`);
    const kart = kesif.konular.find((c) => c.aday === aday);
    if (kart === undefined) throw new Bulunamadi(`konu bulunamadı: ${aday}`);
    if (kesif.durum !== "konu_bekliyor") throw new Cakisma("keşif konu seçimi beklemiyor");
    if (!kart.tiklanabilir) throw new Reddedildi(kart.neden_tiklanamaz ?? "bu konu seçilemez");
    if (kesif.oyun === null) throw new Cakisma("keşif kaydında oyun yok");
    const oyun = kesif.oyun;

    const rez = "aday:" + aday;
    if (!this.b.rezervasyon.al(rez)) throw new Cakisma("bu konu için iş zaten başlatılıyor");
    try {
      if (this.adayIsiVar(aday)) throw new Cakisma("bu konu için iş zaten var");
      if (this.b.diskBosGb() < AZAMI_DISK_GB) throw new DiskDolu(`disk boş alanı ${AZAMI_DISK_GB} GB'tan az`);

      const { oyun_slug: oyunSlug } = await this.b.motor.kimlik(oyun.kisa_ad, kart.baslik);
      // await sonrası: ad seçimi ile bellek kaydı arasında await yok (iki iş aynı adı alamaz).
      const konuSlug = aday.includes("--") ? aday.slice(aday.indexOf("--") + 2) : aday;
      const ad = this.adSec(oyunSlug, konuSlug);
      const simdi = this.simdi();
      const adimlar = Object.fromEntries(ADIMLAR.map((a) => [a, "bekliyor"])) as IsKaydi["adimlar"];
      const kayit: IsKaydi = {
        aday,
        oyun,
        tur: kesif.secilen_tur ?? "",
        baslik: kart.baslik,
        kesif: kesifKimligi,
        asama: "hazirlik",
        durum: "sirada",
        adimlar,
        onayli_metin_sha: null,
        cekimler_sha: null,
        metin_uyarilari: [],
        geri_donus_nedeni: null,
        kare_uyarilari: [],
        oturum: null,
        kontrol_turu: 0,
        hata: null,
        olusturma: simdi,
        guncelleme: simdi,
        paket: null,
      };
      this.girisYaz(ad, kayit);
      this.kuyrugaAl(ad, "hazirlik", (sinyal, takip) => this.hazirlikKosusu(ad, sinyal, takip));
      return kayit;
    } finally {
      // Kayıt belleğe girdi ise "bu aday için iş var" denetimi devralır; başarısızsa tekrar denenebilir.
      this.b.rezervasyon.birak(rez);
    }
  }

  metniDuzelt(ad: string, not: string): IsKaydi {
    const duzgun = not.trim();
    if (duzgun === "" || duzgun.length > AZAMI_NOT) throw new GecersizGirdi(`not 1-${AZAMI_NOT} karakter olmalı`);
    const kayit = this.varOlan(ad);
    if (kayit.asama !== "metin_onayi") throw new Cakisma("iş metin onayı aşamasında değil");
    if (kayit.durum !== "bekliyor") throw new Cakisma("iş şu an metin düzeltmeye uygun değil");
    const yeni: IsKaydi = { ...kayit, durum: "sirada" };
    this.girisYaz(ad, yeni);
    this.kuyrugaAl(ad, "yan", (sinyal, takip) => this.duzeltKosusu(ad, duzgun, sinyal, takip));
    return yeni;
  }

  /** Karar verilince (uyarı döndü ya da donduruldu ve üretim sıraya girdi) çözülür. */
  async metniOnayla(ad: string, metin: string, uyarilariKabul: boolean): Promise<IsKaydi> {
    const duzgun = normalles(metin);
    if (duzgun === "" || duzgun.length > AZAMI_METIN) throw new GecersizGirdi(`metin 1-${AZAMI_METIN} karakter olmalı`);
    const kayit = this.varOlan(ad);
    if (kayit.asama !== "metin_onayi" || kayit.durum !== "bekliyor") throw new Cakisma("iş metin onayı beklemiyor");
    const rez = "onay:" + ad;
    if (!this.b.rezervasyon.al(rez)) throw new Cakisma("bu iş için metin onayı zaten sürüyor");
    try {
      this.girisYaz(ad, { ...kayit, durum: "sirada" });
      const son = await this.kuyrugaAl(
        ad,
        "yan",
        (sinyal, takip) => this.onayKosusu(ad, duzgun, uyarilariKabul, sinyal, takip),
        () => this.b.rezervasyon.birak(rez),
      );
      if (son === null) throw new Bulunamadi(`iş kaydı okunamadı: ${ad}`);
      return son;
    } catch (h) {
      this.b.rezervasyon.birak(rez);
      throw h;
    }
  }

  durdur(ad: string): IsKaydi {
    const kayit = this.varOlan(ad);
    if (!this.b.sira.iptal("is:" + ad)) throw new Cakisma("durdurulacak çalışan ya da bekleyen bir iş yok");
    if (kayit.asama === "metin_onayi") return { ...kayit, durum: "bekliyor" };
    return { ...kayit, durum: "durduruldu" };
  }

  surdur(ad: string): IsKaydi {
    const kayit = this.varOlan(ad);
    if (kayit.durum !== "hata" && kayit.durum !== "durduruldu" && kayit.durum !== "yarida") {
      throw new Cakisma("iş sürdürülemez durumda");
    }
    if (kayit.asama === "bitti") throw new Cakisma("iş zaten bitti");
    if (kayit.asama === "metin_onayi") {
      // Yan koşu (düzelt/denetle) başarısız olmuştu: devam edilecek adım yok, kullanıcı yeniden dener.
      const yeni: IsKaydi = { ...kayit, durum: "bekliyor", hata: null };
      this.girisYaz(ad, yeni);
      return yeni;
    }
    let yeni = kayit;
    const ilk = ilkBitmeyen(kayit);
    if (ilk !== null && kayit.adimlar[ilk] === "hata") yeni = sifirla(yeni, [ilk]);
    yeni = { ...yeni, durum: "sirada", hata: null };
    this.girisYaz(ad, yeni);
    if (kayit.asama === "hazirlik") {
      this.kuyrugaAl(ad, "hazirlik", (sinyal, takip) => this.hazirlikKosusu(ad, sinyal, takip));
    } else {
      this.kuyrugaAl(ad, "uretim", (sinyal, takip) => this.uretimKosusu(ad, sinyal, takip));
    }
    return yeni;
  }

  // ---- iç: kayıt ve sıra ----

  private simdi(): string {
    return (this.b.saat ?? (() => new Date()))().toISOString();
  }

  private varOlan(ad: string): IsKaydi {
    const kayit = this.oku(ad);
    if (kayit === null) throw new Bulunamadi(`iş bulunamadı: ${ad}`);
    return kayit;
  }

  /** Bellekteki kayıtlar önce bakılır: çalışan işin is.json'ına (motor yazıyor olabilir) dokunulmaz. */
  private adayIsiVar(aday: string): boolean {
    for (const k of this.bellek.values()) if (k.aday === aday) return true;
    for (const ad of isListele(this.b.k)) {
      if (this.bellek.has(ad)) continue;
      try {
        const ham = JSON.parse(fs.readFileSync(path.join(isYolu(this.b.k, ad), "is.json"), "utf8")) as { aday?: unknown };
        if (ham.aday === aday) return true;
      } catch {
        /* okunamayan kayıt aday eşleştirmesine katılmaz */
      }
    }
    return false;
  }

  private adSec(oyunSlug: string, konuSlug: string): string {
    const taban = `${oyunSlug}-${konuSlug}`;
    const kes = (s: string, uzunluk: number): string => s.slice(0, uzunluk).replace(/-+$/u, "");
    for (let n = 1; n < 1000; n++) {
      const sonek = n === 1 ? "" : `-${n}`;
      const ad = kes(taban, AZAMI_AD - sonek.length) + sonek;
      if (!adGecerli(ad)) throw new GecersizGirdi(`geçersiz iş adı üretildi: ${ad}`);
      if (!this.bellek.has(ad) && !fs.existsSync(isYolu(this.b.k, ad))) return ad;
    }
    throw new Error("iş adı üretilemedi");
  }

  /** Eşzamanlı giriş yazımı: sıra boşsa diske de yazılır, değilse iş başlayınca yazılır. */
  private girisYaz(ad: string, kayit: IsKaydi): void {
    const yeni = { ...kayit, guncelleme: this.simdi() };
    this.bellek.set(ad, yeni);
    if (this.b.sira.calisan() === null) this.yaz(ad, yeni);
  }

  /** Sıranın içinden: bellek ve disk birlikte. Yazım başarısızsa kayıt bellekte kalır. */
  private yaz(ad: string, kayit: IsKaydi): IsKaydi {
    const yeni = { ...kayit, guncelleme: this.simdi() };
    this.bellek.set(ad, yeni);
    this.yazilamayan.add(ad);
    isYaz(this.b.k, ad, yeni);
    this.yazilamayan.delete(ad);
    return yeni;
  }

  private olay(ad: string, tur: Olay["tur"], ileti: string, adim?: Adim): void {
    kaydetVeYayinla(this.b.k, this.b.yayin, ad, { tur, ileti, ...(adim !== undefined ? { adim } : {}) });
  }

  private etiket(ad: string): string {
    return "is:" + ad;
  }

  /**
   * İşin koşusunu sıraya alır. Dönen söz hiçbir zaman reddedilmez: koşu bitince (ya da hiç çalışmadan
   * düşürülünce) işin son kaydıyla çözülür.
   */
  private kuyrugaAl(ad: string, tur: Tur, govde: (sinyal: AbortSignal, takip: Takip) => Promise<void>, birak?: () => void): Promise<IsKaydi | null> {
    const takip: Takip = { adim: null, asama: "başlangıç" };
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
          if (sinyal.aborted) throw iptalHatasi();
          this.yaz(ad, this.varOlan(ad));
          await govde(sinyal, takip);
        } catch (h) {
          this.basarisiz(ad, tur, takip, h);
        } finally {
          birak?.();
          this.bellekTemizle(ad);
        }
        return son();
      })
      .catch((h: unknown): IsKaydi | null => {
        // İş hiç çalışmadı (durdur ile sıradan düşürüldü) ya da hata kaydı yazılamadı.
        birak?.();
        this.calismadanDustu(ad, tur, h);
        return son();
      });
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
    this.bellek.set(ad, yeni);
    // Sıra meşgulse kapı yazımı ihlal sayardı: kayıt, bu işin kendi küçük koşusuyla diske yazılır.
    if (this.b.sira.calisan() === null) {
      try {
        this.yaz(ad, yeni);
        this.bellek.delete(ad);
      } catch {
        /* kayıt bellekte kalır */
      }
      return;
    }
    this.b.sira
      .ekle(this.etiket(ad), async () => {
        try {
          this.yaz(ad, this.bellek.get(ad) ?? yeni);
          this.bellekTemizle(ad);
        } catch {
          /* kayıt bellekte kalır */
        }
      })
      .catch(() => undefined);
  }

  private basarisiz(ad: string, tur: Tur, takip: Takip, h: unknown): void {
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
    if (h instanceof Error && h.name === "AbortError") {
      yeni = { ...adimiYap(kayit, "bekliyor"), durum: tur === "yan" ? "bekliyor" : "durduruldu", hata: null };
      olayIletisi = `${takip.asama} iptal edildi`;
    } else if (h instanceof KapiIhlali) {
      const ileti = `kapı ihlali: ${h.ihlaller.map((i) => i.yol).join(", ")}`;
      yeni = { ...adimiYap(kayit, "hata"), durum: "hata", hata: { adim, ileti } };
      olayIletisi = `kapı ihlali (${takip.asama}): ajan izinli alanın dışına dokundu`;
    } else if (h instanceof Kilitli) {
      const ileti = "sunucu kilitli: korunan dosyalar değişti; düzeltip sunucuyu yeniden başlat";
      yeni = { ...adimiYap(kayit, "hata"), durum: "hata", hata: { adim, ileti } };
      olayIletisi = `sunucu kilitli (${takip.asama})`;
    } else {
      let ileti: string;
      if (h instanceof MotorHatasi) ileti = `${h.komut}: ${h.sonSatirlar.slice(-5).join(" | ")}`.trim();
      else if (h instanceof Error && h.name === "AjanCiktiHatasi") ileti = h.message;
      else ileti = `${takip.asama} başarısız: ${h instanceof Error ? h.message : "bilinmeyen hata"}`;
      // Yan koşuda (düzelt/denetle) iş metin onayında kalır; kullanıcı yeniden deneyebilir.
      yeni = { ...adimiYap(kayit, "hata"), durum: tur === "yan" ? "bekliyor" : "hata", hata: { adim, ileti } };
      olayIletisi = kisalt(ileti);
    }
    try {
      this.olay(ad, "hata", olayIletisi);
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
    const kayit = this.yaz(ad, { ...gecis(this.varOlan(ad), adim, "suruyor"), durum: "calisiyor" });
    this.olay(ad, "adim", `${adim} başlıyor`, adim);
    return kayit;
  }

  private adimBitir(ad: string, adim: Adim, ek: Partial<IsKaydi> = {}): IsKaydi {
    const kayit = this.yaz(ad, { ...gecis(this.varOlan(ad), adim, "bitti"), ...ek });
    this.olay(ad, "adim", `${adim} bitti`, adim);
    return kayit;
  }

  /** Adımı hata yapar, durumu verilen son duruma çeker (süren adım yoksa yalnız durum). */
  private adimiSonlandir(ad: string, adim: Adim, durum: IsKaydi["durum"], ileti: string): IsKaydi {
    const kayit = this.varOlan(ad);
    const k = kayit.adimlar[adim] === "suruyor" ? gecis(kayit, adim, "hata") : kayit;
    const yeni = this.yaz(ad, { ...k, durum, hata: { adim, ileti } });
    this.olay(ad, "durum", kisalt(ileti));
    return yeni;
  }

  /** Ajanı bütünlük kapısı içinde çalıştırır; sunucunun yazdığı tek dosya canlı olay günlüğüdür. */
  private ajanCalistir<T>(ad: string, asama: AjanAsamasi, girdi: unknown, sema: z.ZodType<T>, oturum: string | null, sinyal: AbortSignal) {
    const dizin = isYolu(this.b.k, ad);
    return this.b.butunluk.korumali([{ dosya: path.join(dizin, "olaylar.jsonl") }], () =>
      this.b.ajan.calistir({
        asama,
        girdi,
        sema,
        calismaDizini: dizin,
        yazilabilir: yazilabilirYollar(asama, null),
        oturum,
        sinyal,
        olay: (ileti) => this.olay(ad, "ajan", kisalt(ileti)),
      }),
    );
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

  private kuyrukOnayliMi(kuyrukDizini: string, aday: string): boolean {
    let ham: string;
    try {
      ham = fs.readFileSync(path.join(kuyrukDizini, "dogrulama.json"), "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return false;
      throw e;
    }
    const j = z.record(z.string(), z.unknown()).parse(JSON.parse(ham));
    const kayit = Object.hasOwn(j, aday) ? j[aday] : undefined;
    return typeof kayit === "object" && kayit !== null && (kayit as { durum?: unknown }).durum === "onaylandi";
  }

  private konuAciklamasi(kayit: IsKaydi): string {
    return this.b.kesifOku(kayit.kesif)?.konular.find((c) => c.aday === kayit.aday)?.aciklama ?? "";
  }

  private taslakMetni(ad: string): MetinCiktisi {
    const ham = taslakOku(this.b.k, ad, "metin.json");
    if (ham === null) throw new Error("metin taslağı yok");
    return MetinCiktisiSemasi.parse(JSON.parse(ham));
  }

  // ---- iç: koşular ----

  private async hazirlikKosusu(ad: string, sinyal: AbortSignal, takip: Takip): Promise<void> {
    const kontrol = (): void => {
      if (sinyal.aborted) throw iptalHatasi();
    };
    const { motor, k } = this.b;
    let kayit = this.varOlan(ad);
    const { kuyruk_dizini: kuyrukDizini } = await motor.kimlik(kayit.oyun.ad);
    kontrol();

    if (kayit.adimlar.onay !== "bitti") {
      kayit = this.adimBasla(ad, "onay", takip);
      // Kuyruk kaydı zaten onaylıysa (önceki deneme) motor yeniden çağrılmaz.
      if (!this.kuyrukOnayliMi(kuyrukDizini, kayit.aday)) await this.b.motor.onayla(kayit.aday);
      kontrol();
      this.adimBitir(ad, "onay");
    }

    kayit = this.varOlan(ad);
    if (kayit.adimlar.topla !== "bitti") {
      kayit = this.adimBasla(ad, "topla", takip);
      // topla sürerken is.json'a dokunulmaz (motor yazıyor); sonra tam kayıt geri yazılır.
      await motor.topla(ad, kayit.aday, sinyal);
      kontrol();
      this.yaz(ad, this.varOlan(ad)); // motorun aday/oyun/tur anahtarlarını sunucu kaydıyla aynı yapar
      const sayi = Object.keys(this.kaynaklariOku(ad)).length;
      if (sayi < 2) {
        kaynaklariSil(k, ad);
        this.adimiSonlandir(ad, "topla", "goruntu_yetersiz", `yalnız ${sayi} kaynak indirilebildi`);
        return;
      }
      this.adimBitir(ad, "topla");
    }

    kayit = this.varOlan(ad);
    if (kayit.adimlar.metin !== "bitti") {
      kayit = this.adimBasla(ad, "metin", takip);
      takip.asama = "ajan (metin)";
      const kaynaklar = this.kaynaklariOku(ad);
      this.olay(ad, "ajan", "metin için ajan başlıyor");
      const { cikti, oturum } = await this.ajanCalistir(
        ad,
        "metin",
        { oyun: kayit.oyun, tur: kayit.tur, baslik: kayit.baslik, aciklama: this.konuAciklamasi(kayit), kaynaklar, is_dizini: isYolu(k, ad) },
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
        this.adimiSonlandir(ad, "metin", "goruntu_yetersiz", cikti.goruntu_yetersiz.neden);
        return;
      }
      this.adimBitir(ad, "metin", { oturum, asama: "metin_onayi", durum: "bekliyor", hata: null });
      this.olay(ad, "durum", "metin onayı bekleniyor");
    }
  }

  private async duzeltKosusu(ad: string, not: string, sinyal: AbortSignal, takip: Takip): Promise<void> {
    const { k } = this.b;
    takip.asama = "ajan (metin düzeltme)";
    const kayit = this.yaz(ad, { ...this.varOlan(ad), durum: "calisiyor" });
    const taslak = this.taslakMetni(ad);
    this.olay(ad, "ajan", "metin düzeltme için ajan başlıyor");
    const { cikti, oturum } = await this.ajanCalistir(ad, "metin_duzelt", { taslak, not }, MetinCiktisiSemasi, kayit.oturum, sinyal);
    if (sinyal.aborted) throw iptalHatasi();
    if (cikti.goruntu_yetersiz !== null) throw new Error(`düzeltme ajanı görüntüyü yetersiz buldu: ${cikti.goruntu_yetersiz.neden}`);
    taslakYaz(k, ad, "metin.json", JSON.stringify(cikti, null, 1) + "\n");
    this.yaz(ad, { ...this.varOlan(ad), durum: "bekliyor", oturum, metin_uyarilari: [], hata: null });
    this.olay(ad, "ajan", "metin düzeltme için ajan bitti");
    this.olay(ad, "durum", "metin onayı bekleniyor");
  }

  private async onayKosusu(ad: string, metin: string, uyarilariKabul: boolean, sinyal: AbortSignal, takip: Takip): Promise<void> {
    const { k } = this.b;
    takip.asama = "metin onayı";
    const kayit = this.yaz(ad, { ...this.varOlan(ad), durum: "calisiyor" });
    const taslak = this.taslakMetni(ad);
    let uyarilar: IsKaydi["metin_uyarilari"] = [];
    let oturum = kayit.oturum;
    if (metin !== normalles(taslak.metin)) {
      takip.asama = "ajan (metin denetimi)";
      this.olay(ad, "ajan", "metin denetimi için ajan başlıyor");
      const s = await this.ajanCalistir(ad, "metin_denetle", { metin, iddialar: taslak.iddialar }, MetinDenetimiSemasi, oturum, sinyal);
      if (sinyal.aborted) throw iptalHatasi();
      uyarilar = s.cikti.dayanaksiz;
      oturum = s.oturum;
      this.olay(ad, "ajan", `metin denetimi için ajan bitti: ${uyarilar.length} dayanaksız cümle`);
    }
    takip.asama = "metin onayı";
    if (uyarilar.length > 0 && !uyarilariKabul) {
      this.yaz(ad, { ...this.varOlan(ad), durum: "bekliyor", oturum, metin_uyarilari: uyarilar });
      this.olay(ad, "durum", "dayanaksız cümleler var: kullanıcı onayı bekleniyor");
      return;
    }
    if (sinyal.aborted) throw iptalHatasi();
    const sha = metniDondur(k, ad, metin, taslak.iddialar);
    this.yaz(ad, {
      ...this.varOlan(ad),
      asama: "uretim",
      durum: "sirada",
      oturum,
      onayli_metin_sha: sha,
      geri_donus_nedeni: null,
      metin_uyarilari: uyarilar,
      hata: null,
    });
    this.olay(ad, "durum", "metin onaylandı ve donduruldu; üretim sıraya alındı");
    this.kuyrugaAl(ad, "uretim", (s, t) => this.uretimKosusu(ad, s, t));
  }

  /**
   * Üretim koşusu: Görev 12 bu gövdeyi gerçek adımlarla (seslendir ... temizlik) genişletir. Şimdilik
   * enjekte edilen işlev çağrılır; son durumu o işlev (ya da Görev 12) belirler.
   */
  private async uretimKosusu(ad: string, sinyal: AbortSignal, takip: Takip): Promise<void> {
    takip.asama = "üretim";
    this.yaz(ad, { ...this.varOlan(ad), durum: "calisiyor", hata: null });
    this.olay(ad, "durum", "üretim başlıyor");
    await (this.b.uretimKosusu ?? (async () => undefined))(ad, sinyal);
  }
}
