import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { Ajan } from "./ajan.js";
import { ajanOlaySuzgeci } from "./ajan-izinleri.js";
import { adaylariKur, kartlariKur, type VideoKaynagi } from "./adaylar.js";
import { KILIT_ILETISI, type Butunluk, type Izin } from "./butunluk.js";
import { isOku, isYaz, kesifListele, kesifOku, kesifOlaylariOku, kesifYaz } from "./durum.js";
import { AjanOturumYokHatasi, Bulunamadi, Cakisma, GecersizGirdi, KapiIhlali, Kilitli, Reddedildi } from "./hatalar.js";
import { ihlaliSinifla, kurbanKaydi } from "./ihlal.js";
import type { Motor } from "./motor.js";
import { KonuCiktisiSemasi, TurCiktisiSemasi } from "./semalar.js";
import { kesifKaydetVeYayinla, type OlayYayini, type Rezervasyon, type Sira } from "./sira.js";
import { OyunSemasi, TaramaSatiriSemasi, type BilinenOlayEki, type Kesif, type Olay, type Oyun, type TaramaSatiri, type Video } from "./tipler.js";
import { adGecerli, gercekYol, type Kokler } from "./yollar.js";

export type TurTanimi = {
  ad: string;
  aciklama: string;
  sorgular?: string[];
  gun?: number | null;
  uretilebilir: boolean;
  oyun?: Oyun | null;
};

export type KesifAyari = {
  turler: Record<string, TurTanimi>;
  kara_liste: Record<string, string[]>;
};

export type KesifBagimliliklari = {
  k: Kokler;
  motor: Motor;
  ajan: Ajan;
  butunluk: Butunluk;
  sira: Sira;
  rezervasyon: Rezervasyon;
  yayin: OlayYayini;
  kaynakUret: (taramaVideolari: Record<string, Video>) => VideoKaynagi;
  ayar: KesifAyari;
  /**
   * Keşif ajanı başka işlerin dosyalarına dokununca o işleri kurcalanmış işaretler (sıranın içinden çağrılır).
   * Varsayılan: yalnız diskteki kayıt. Gerçek kurulumda `IsAkisi.kurbanlariIsaretle` verilir (bellekteki kayıt da).
   */
  kurbanlariIsaretle?: (adlar: string[]) => void;
  /** Test için: keşif kimliği üreteci (varsayılan: "k-" + 10 küçük harf/rakam). */
  kimlikUret?: () => string;
  /** Test için: saat. */
  saat?: () => Date;
};

const AZAMI_GIRDI = 80;
const AZAMI_SURE = 900;
const OLAY_AZAMI = 200;
const KONTROL_KARAKTERI = /[\u0000-\u001f\u007f]/u;
const YASAKLI_KARAKTER = /[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u;
const VIDEO_METNI_YASAKLARI = new RegExp(YASAKLI_KARAKTER.source, "gu");
const DINLENME_DURUMLARI: ReadonlySet<Kesif["durum"]> = new Set(["oyun_bekliyor", "tur_bekliyor", "konu_bekliyor", "hata"]);
const BASE36 = "0123456789abcdefghijklmnopqrstuvwxyz";
const KONU_BEKLENIYOR = "konu seçimi bekleniyor";

function varsayilanKimlik(): string {
  let s = "k-";
  for (const b of randomBytes(10)) s += BASE36[b % 36];
  return s;
}

function iptalHatasi(): Error {
  const e = new Error("iş iptal edildi");
  e.name = "AbortError";
  return e;
}

function kisalt(m: string): string {
  const tek = m.replace(/\s+/gu, " ").trim();
  return tek.length > OLAY_AZAMI ? tek.slice(0, OLAY_AZAMI) + "…" : tek;
}

function videoMetni(metin: string): string {
  metin = metin.replace(VIDEO_METNI_YASAKLARI, "");
  if (metin.length <= 300) return metin;
  return metin.slice(0, 300).replace(/[\uD800-\uDBFF]$/u, "");
}

function zamanDamgasi(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function oyunuSinirla(o: Oyun): void {
  const gecersiz = (alan: string): never => {
    throw new Error(`ajanın verdiği oyun bilgisi geçersiz: ${alan}`);
  };
  const temiz = (m: string, azami: number): boolean => m.length >= 1 && m.length <= azami && !YASAKLI_KARAKTER.test(m);
  if (!temiz(o.ad, 80)) gecersiz("ad");
  if (!temiz(o.kisa_ad, 20)) gecersiz("kisa_ad");
  if (o.takma_adlar.length > 8 || !o.takma_adlar.every((t) => temiz(t, 40))) gecersiz("takma_adlar");
  if (o.yayinci !== null && !temiz(o.yayinci, 60)) gecersiz("yayinci");
}

type Takip = { asama: string };

/**
 * Keşif akışı, aşama 1–2: oyun adı -> tür önerisi -> tarama -> konu kartları.
 * Ajan güvenilmezdir: her ajan çalışması bütünlük kapısından geçer, hiçbir dosya yazamaz ve bu dosya
 * hiçbir adayı kabul edemez (kabul yalnız kimliği doğrulanmış "konu seç" isteğinin işidir).
 */
export class KesifAkisi {
  // Sıra meşgulken kapı sunucunun kendi yazımını da ihlal sayar (keşif kökü korunur); bu yüzden sıraya
  // giren isteğin kaydı bellekte tutulur ve dosyaya işin kendisi başlayınca yazılır.
  private readonly bellek = new Map<string, Kesif>();
  /** Diske henüz yazılamamış kayıtlar (bellekteki kayıt kazanır). */
  private readonly yazilmamis = new Set<string>();
  /** Sırada bekleyen ya da çalışan iş sayısı (keşif başına). */
  private readonly kuyrukta = new Map<string, number>();
  private readonly asamaBaslangiclari = new Map<string, number>();

  /** `isler/` kökünün gerçek yolu: başlangıçta bir kez çözülür; ajan çalıştıktan sonra yeniden çözülmez. */
  readonly #islerGercek: string;

  constructor(private readonly b: KesifBagimliliklari) {
    this.#islerGercek = gercekYol(b.k.isler);
  }

  /** Güncel kayıt: bellekteki (henüz yazılmamış olabilir) ya da diskteki; yoksa null. */
  oku(kimlik: string): Kesif | null {
    if (!adGecerli(kimlik)) throw new GecersizGirdi(`geçersiz keşif kimliği: ${kimlik}`);
    this.bosta();
    const kayit = this.kopya(this.al(kimlik));
    const baslangic = this.asamaBaslangiclari.get(kimlik);
    if (kayit?.kalan_sure_tahmini_ms != null && baslangic !== undefined) {
      kayit.kalan_sure_tahmini_ms = Math.max(0, kayit.kalan_sure_tahmini_ms - Math.max(0, this.simdi().getTime() - baslangic));
    }
    return kayit;
  }

  /** Bilinen tüm keşif kimlikleri: diskteki ve henüz yazılmamış bellektekiler (sıralı, tekrarsız). */
  listele(): string[] {
    this.bosta();
    return [...new Set([...kesifListele(this.b.k), ...this.bellek.keys()])].sort();
  }

  private al(kimlik: string): Kesif | null {
    return this.bellek.get(kimlik) ?? kesifOku(this.b.k, kimlik);
  }

  private kopya(kayit: Kesif | null): Kesif | null {
    return kayit === null ? null : structuredClone(kayit);
  }

  private simdi(): Date {
    return this.b.saat?.() ?? new Date();
  }

  baslat(girdi: string): Kesif {
    this.bosta();
    const ad = girdi.trim();
    if (ad === "") throw new GecersizGirdi("oyun adı boş olamaz");
    if (ad.length > AZAMI_GIRDI) throw new GecersizGirdi(`oyun adı en çok ${AZAMI_GIRDI} karakter olabilir`);
    if (KONTROL_KARAKTERI.test(ad)) throw new GecersizGirdi("oyun adı denetim karakteri içeremez");

    const uret = this.b.kimlikUret ?? varsayilanKimlik;
    let kimlik = uret();
    for (let n = 0; n < 20 && adGecerli(kimlik) && this.al(kimlik) !== null; n++) kimlik = uret();
    if (!adGecerli(kimlik) || this.al(kimlik) !== null) throw new Error("keşif kimliği üretilemedi");

    const kayit: Kesif = {
      kimlik,
      girdi: ad,
      durum: "calisiyor",
      oyun: null,
      belirsiz: [],
      turler: [],
      secilen_tur: null,
      konular: [],
      reddedilen: [],
      oturum: null,
      hata: null,
      kesif_asamasi: null,
      tarama_baslangici: null,
      hata_asamasi: null,
      kalan_sure_tahmini_ms: null,
      olusturma: this.simdi().toISOString(),
    };
    this.girisYaz(kayit);
    this.kuyrugaAl(kimlik, (sinyal, takip) => this.turAsamasi(kimlik, ad, sinyal, takip));
    return structuredClone(kayit);
  }

  oyunSec(kimlik: string, ad: string): Kesif {
    this.bosta();
    const kayit = this.varOlan(kimlik);
    if (kayit.durum !== "oyun_bekliyor") throw new Cakisma("keşif oyun seçimi beklemiyor");
    if (!kayit.belirsiz.some((x) => x.ad === ad)) throw new Reddedildi("seçilen oyun önerilen adaylar arasında değil");
    const yeni: Kesif = { ...kayit, durum: "calisiyor", hata: null };
    this.girisYaz(yeni);
    this.kuyrugaAl(kimlik, (sinyal, takip) => this.turAsamasi(kimlik, ad, sinyal, takip));
    return structuredClone(yeni);
  }

  turSec(kimlik: string, anahtar: string): Kesif {
    this.bosta();
    const kayit = this.varOlan(kimlik);
    if (kayit.durum !== "tur_bekliyor") throw new Cakisma("keşif tür seçimi beklemiyor");
    const secim = kayit.turler.find((t) => t.anahtar === anahtar);
    const tanim = Object.hasOwn(this.b.ayar.turler, anahtar) ? this.b.ayar.turler[anahtar] : undefined;
    if (secim === undefined || tanim === undefined) throw new Reddedildi("bilinmeyen tür");
    if (secim.kilitli || !tanim.uretilebilir) throw new Reddedildi("bu tür henüz üretilemiyor");
    if (kayit.oyun === null) throw new Cakisma("keşif kaydında oyun yok");
    const rezervasyon = "kesif-tur:" + kimlik;
    if (!this.b.rezervasyon.al(rezervasyon)) throw new Cakisma("bu keşif için tür seçimi zaten sürüyor");

    const yeni: Kesif = { ...kayit, durum: "taraniyor", secilen_tur: anahtar, hata: null };
    try {
      this.girisYaz(yeni);
      const oyun = kayit.oyun;
      this.kuyrugaAl(
        kimlik,
        (sinyal, takip) => this.konuAsamasi(kimlik, oyun, anahtar, secim.ad, secim.aciklama, sinyal, takip),
        () => this.b.rezervasyon.birak(rezervasyon),
      );
    } catch (h) {
      this.b.rezervasyon.birak(rezervasyon);
      throw h;
    }
    return structuredClone(yeni);
  }

  // ---- iç ----

  private varOlan(kimlik: string): Kesif {
    if (!adGecerli(kimlik)) throw new GecersizGirdi(`geçersiz keşif kimliği: ${kimlik}`);
    const kayit = this.al(kimlik);
    if (kayit === null) throw new Bulunamadi(`keşif bulunamadı: ${kimlik}`);
    return kayit;
  }

  /** Eşzamanlı giriş yazımı: sıra boşsa diske de yazılır, değilse iş başlayınca yazılır. */
  private girisYaz(kayit: Kesif): void {
    this.bellek.set(kayit.kimlik, kayit);
    this.yazilmamis.add(kayit.kimlik);
    this.bosta();
  }

  /** Sıranın içinden: bellek ve disk birlikte; yazım başarısızsa kayıt "yazılmamış" kalır ve hata fırlar. */
  private yaz(kayit: Kesif): void {
    this.bellek.set(kayit.kimlik, kayit);
    this.yazilmamis.add(kayit.kimlik);
    kesifYaz(this.b.k, kayit.kimlik, kayit);
    this.yazilmamis.delete(kayit.kimlik);
  }

  /** Yazılmamış kayıtları diske boşaltır (yalnız sıra boşken ya da sıranın içinden çağrılır). */
  private bosalt(): void {
    for (const kimlik of [...this.yazilmamis]) {
      const kayit = this.bellek.get(kimlik);
      if (kayit === undefined) {
        this.yazilmamis.delete(kimlik);
        continue;
      }
      try {
        this.yaz(kayit);
      } catch {
        /* bellekte kalır; sonraki fırsatta yeniden denenir */
      }
    }
    for (const kimlik of [...this.bellek.keys()]) this.temizle(kimlik);
  }

  private bosta(): void {
    if (this.b.sira.calisan() === null) this.bosalt();
  }

  /** Diskte olan, dinlenme durumundaki ve sırada işi kalmayan keşif bellekten çıkar. */
  private temizle(kimlik: string): void {
    const kayit = this.bellek.get(kimlik);
    if (kayit === undefined || this.yazilmamis.has(kimlik) || (this.kuyrukta.get(kimlik) ?? 0) > 0) return;
    if (DINLENME_DURUMLARI.has(kayit.durum)) this.bellek.delete(kimlik);
  }

  private olay(kimlik: string, tur: Olay["tur"], ileti: string, ek?: BilinenOlayEki, zaman = this.simdi()): void {
    kesifKaydetVeYayinla(this.b.k, this.b.yayin, kimlik, { tur, ileti, ...(ek !== undefined ? { ek } : {}) }, () => zaman);
  }

  private asamaTahminleri(kimlik: string): Map<string, number> {
    const sureler = new Map<string, number[]>();
    for (const eski of kesifListele(this.b.k)) {
      if (eski === kimlik) continue;
      try {
        let onceki: { asama: string; zaman: number } | undefined;
        for (const olay of kesifOlaylariOku(this.b.k, eski)) {
          const asama = olay.ek?.cesit === "kesif_asamasi" && typeof olay.ek.asama === "string" ? olay.ek.asama : null;
          const bitis = olay.tur === "durum" && olay.ileti === KONU_BEKLENIYOR;
          if (asama === null && !bitis) continue;
          const zaman = Date.parse(olay.zaman);
          if (!Number.isFinite(zaman)) continue;
          if (onceki && zaman >= onceki.zaman) {
            const olcumler = sureler.get(onceki.asama) ?? [];
            olcumler.push(zaman - onceki.zaman);
            sureler.set(onceki.asama, olcumler);
          }
          onceki = asama === null ? undefined : { asama, zaman };
        }
      } catch {
        // Okunamayan eski keşifler süre tahminine katılmaz.
      }
    }
    return new Map([...sureler].map(([asama, sureler]) => {
      sureler.sort((a, b) => a - b);
      const sol = sureler[Math.floor((sureler.length - 1) / 2)]!;
      const sag = sureler[Math.floor(sureler.length / 2)]!;
      return [asama, Math.round((sol + sag) / 2)];
    }));
  }

  private asamaDegistir(kimlik: string, asama: "tarama" | "dogrulama" | "siralama", tahminler: ReadonlyMap<string, number>, tur: Olay["tur"], ileti: string): void {
    const kayit = this.varOlan(kimlik);
    const zaman = this.simdi();
    this.asamaBaslangiclari.set(kimlik, zaman.getTime());
    this.yaz({
      ...kayit,
      kesif_asamasi: asama,
      tarama_baslangici: asama === "tarama" ? zaman.toISOString() : kayit.tarama_baslangici,
      kalan_sure_tahmini_ms: tahminler.get(asama) ?? null,
    });
    this.olay(kimlik, tur, ileti, { cesit: "kesif_asamasi", asama }, zaman);
  }

  private olayDosyasi(kimlik: string): Izin {
    return { dosya: path.join(this.b.k.kesif, `${kimlik}.olaylar.jsonl`) };
  }

  private kuyrugaAl(kimlik: string, govde: (sinyal: AbortSignal, takip: Takip) => Promise<void>, birak?: () => void): void {
    const takip: Takip = { asama: "başlangıç" };
    this.kuyrukta.set(kimlik, (this.kuyrukta.get(kimlik) ?? 0) + 1);
    let sayildi = false;
    const dus = (): void => {
      if (sayildi) return;
      sayildi = true;
      const n = (this.kuyrukta.get(kimlik) ?? 1) - 1;
      if (n <= 0) this.kuyrukta.delete(kimlik);
      else this.kuyrukta.set(kimlik, n);
    };
    this.b.sira
      .ekle("kesif:" + kimlik, async (sinyal) => {
        try {
          if (sinyal.aborted) throw iptalHatasi();
          this.bosalt(); // sıranın içinde: önceki işlerden kalan kayıtlar da yazılır
          this.yaz(this.varOlan(kimlik));
          await govde(sinyal, takip);
        } catch (h) {
          this.basarisiz(kimlik, takip.asama, h);
        } finally {
          this.asamaBaslangiclari.delete(kimlik);
          birak?.();
          dus();
          this.temizle(kimlik); // yazılamayan kayıt bellekte kalır
        }
      })
      .catch((h: unknown) => {
        // İş hiç çalışmadı (sıradan düşürüldü).
        birak?.();
        dus();
        const kayit = this.bellek.get(kimlik);
        if (kayit === undefined) return;
        this.bellek.set(kimlik, { ...kayit, durum: "hata", hata: h instanceof Error ? h.message : "keşif işi sıradan düştü" });
        this.yazilmamis.add(kimlik);
        this.bosta();
      });
  }

  private basarisiz(kimlik: string, asama: string, h: unknown): void {
    let ileti: string;
    let olayIletisi: string;
    if (h instanceof KapiIhlali) {
      // Keşif ajanının izinli yolu yalnız kendi olay günlüğüdür: ANY ihlal güvenilmezliktir, sunucu kilitlenir.
      this.ihlalSonrasi(kimlik, h);
      ileti = `kapı ihlali: ${h.ihlaller.map((i) => i.yol).join(", ")}`;
      olayIletisi = `kapı ihlali (${asama}): ajan izinli alanın dışına dokundu`;
    } else if (h instanceof Kilitli) {
      ileti = KILIT_ILETISI;
      olayIletisi = `sunucu kilitli (${asama})`;
    } else if (h instanceof Error && h.name === "AbortError") {
      ileti = `${asama} aşaması iptal edildi`;
      olayIletisi = ileti;
    } else if (h instanceof Error && h.name === "AjanCiktiHatasi") {
      ileti = h.message;
      olayIletisi = `ajan çıktısı geçersiz (${asama})`;
    } else {
      const m = h instanceof Error ? h.message : "bilinmeyen hata";
      ileti = `${asama} aşaması başarısız: ${m}`;
      olayIletisi = kisalt(ileti);
    }
    try {
      this.olay(kimlik, "hata", olayIletisi);
    } catch {
      /* olay günlüğü yazılamıyorsa kayıt yine de hata olur */
    }
    try {
      const kayit = this.al(kimlik);
      if (kayit !== null) this.yaz({
        ...kayit, durum: "hata", hata: ileti, hata_asamasi: kayit.kesif_asamasi,
        kesif_asamasi: null, kalan_sure_tahmini_ms: null,
      });
    } catch {
      /* yazılamayan kayıt "yazılmamış" olarak bellekte kalır (yaz bunu önceden işaretler) */
    }
  }

  private ihlalSonrasi(kimlik: string, h: KapiIhlali): void {
    const sinif = ihlaliSinifla({ islerGercek: this.#islerGercek, isler: this.b.k.isler, ad: null, ihlal: h });
    this.b.butunluk.kilitle(`keşif ajanı korunan dosyalara dokundu (${kimlik})`);
    if (sinif.kurbanlar.length === 0) return;
    if (this.b.kurbanlariIsaretle !== undefined) {
      this.b.kurbanlariIsaretle(sinif.kurbanlar);
      return;
    }
    for (const x of sinif.kurbanlar) {
      try {
        const kayit = isOku(this.b.k, x);
        if (kayit !== null) isYaz(this.b.k, x, kurbanKaydi(kayit));
      } catch {
        /* okunamayan kayıt: sunucu zaten kilitli */
      }
    }
  }

  /** Ajanı bütünlük kapısı içinde çalıştırır; sunucunun yazdığı tek dosya canlı olay günlüğüdür. */
  private async ajanCalistir<T>(kimlik: string, asama: "tur" | "konu", girdi: unknown, sema: z.ZodType<T>, oturum: string | null, sinyal: AbortSignal) {
    try {
      return await this.ajanKos(kimlik, asama, girdi, sema, oturum, sinyal);
    } catch (h) {
      if (!(h instanceof AjanOturumYokHatasi) || oturum === null) throw h;
      // Kayıtlı oturum yok: alanı boşalt, oturumsuz bir kez daha dene.
      this.yaz({ ...this.varOlan(kimlik), oturum: null });
      this.olay(kimlik, "ajan", "kayıtlı ajan oturumu yok: yeni oturumla yeniden deneniyor");
      return this.ajanKos(kimlik, asama, girdi, sema, null, sinyal);
    }
  }

  private ajanKos<T>(kimlik: string, asama: "tur" | "konu", girdi: unknown, sema: z.ZodType<T>, oturum: string | null, sinyal: AbortSignal) {
    // Ajanın olay metni (gerçek ajanda model çıktısı) hiçbir yere yazılmaz; yalnız sabit bir canlılık satırı.
    const suzgec = ajanOlaySuzgeci(this.b.saat ?? (() => new Date()), (m) => this.olay(kimlik, "ajan", m));
    return this.b.butunluk.korumali([this.olayDosyasi(kimlik)], () =>
      this.b.ajan.calistir({
        asama,
        girdi,
        sema,
        calismaDizini: this.b.k.depo,
        okunur: [],
        oturum,
        sinyal,
        olay: suzgec,
      }),
    );
  }

  private async turAsamasi(kimlik: string, ad: string, sinyal: AbortSignal, takip: Takip): Promise<void> {
    const katalog = Object.entries(this.b.ayar.turler)
      .filter(([, t]) => t.uretilebilir)
      .map(([anahtar, t]) => ({ anahtar, ad: t.ad, aciklama: t.aciklama }));
    takip.asama = "ajan (tür)";
    this.olay(kimlik, "ajan", "tür önerisi için ajan başlıyor");
    const onceki = this.varOlan(kimlik);
    const { cikti, oturum } = await this.ajanCalistir(kimlik, "tur", { ad, katalog }, TurCiktisiSemasi, onceki.oturum, sinyal);
    this.olay(kimlik, "ajan", "tür önerisi için ajan bitti");

    const kayit = { ...this.varOlan(kimlik), oturum };
    if (cikti.oyun === null) {
      this.yaz({ ...kayit, durum: "oyun_bekliyor", oyun: null, belirsiz: cikti.belirsiz, turler: [], hata: null });
      this.olay(kimlik, "durum", "oyun belirsiz: kullanıcıdan seçim bekleniyor");
      return;
    }
    const oyun = OyunSemasi.parse(cikti.oyun);
    oyunuSinirla(oyun);
    const turler: Kesif["turler"] = [];
    const goruldu = new Set<string>();
    for (const t of cikti.turler) {
      if (goruldu.has(t.anahtar) || !Object.hasOwn(this.b.ayar.turler, t.anahtar)) continue;
      const tanim = this.b.ayar.turler[t.anahtar];
      if (tanim === undefined || !tanim.uretilebilir) continue;
      goruldu.add(t.anahtar);
      turler.push({ anahtar: t.anahtar, ad: tanim.ad, aciklama: t.aciklama, kilitli: false });
    }
    if (turler.length === 0) throw new Error("ajan çıktısında üretilebilir bir tür yok");
    for (const [anahtar, tanim] of Object.entries(this.b.ayar.turler)) {
      if (!tanim.uretilebilir) turler.push({ anahtar, ad: tanim.ad, aciklama: tanim.aciklama, kilitli: true });
    }
    this.yaz({ ...kayit, durum: "tur_bekliyor", oyun, belirsiz: [], turler, hata: null });
    this.olay(kimlik, "durum", `tür seçimi bekleniyor (${turler.filter((t) => !t.kilitli).length} üretilebilir tür)`);
  }

  private async konuAsamasi(
    kimlik: string,
    oyun: Oyun,
    anahtar: string,
    turAdi: string,
    turAciklamasi: string,
    sinyal: AbortSignal,
    takip: Takip,
  ): Promise<void> {
    const kontrol = (): void => {
      if (sinyal.aborted) throw iptalHatasi();
    };
    const { motor } = this.b;

    takip.asama = "tarama";
    const tahminler = this.asamaTahminleri(kimlik);
    this.asamaDegistir(kimlik, "tarama", tahminler, "motor", "YouTube taraması başlıyor");
    const { kuyruk_dizini: kuyrukDizini } = await motor.kimlik(oyun.ad);
    const taramaYolu = await motor.tara(oyun, anahtar, sinyal);
    kontrol();
    const tarama: TaramaSatiri[] = [];
    let atlanan = 0;
    let taramaMetni: string;
    try {
      taramaMetni = fs.readFileSync(taramaYolu, "utf8");
    } catch {
      throw new Error("tarama dosyası okunamadı");
    }
    for (const satir of taramaMetni.split("\n")) {
      if (satir.trim() === "") continue;
      try {
        const r = TaramaSatiriSemasi.safeParse(JSON.parse(satir));
        if (r.success) tarama.push(r.data);
        else atlanan++;
      } catch {
        atlanan++;
      }
    }
    this.olay(kimlik, "motor", `YouTube taraması bitti: ${tarama.length} satır` + (atlanan > 0 ? `, ${atlanan} geçersiz satır atlandı` : ""));
    const taramaVideolari: Record<string, Video> = Object.create(null);
    for (const { videolar } of tarama) {
      for (const v of videolar) {
        if (!Object.hasOwn(taramaVideolari, v.id) && /^[A-Za-z0-9_-]{11}$/u.test(v.id)) {
          this.olay(kimlik, "motor", "tarama videosu bulundu", {
            cesit: "bulunan_video", id: v.id, baslik: videoMetni(v.baslik), kanal: videoMetni(v.kanal),
            url: `https://www.youtube.com/watch?v=${v.id}`, kucuk_resim_url: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`,
          });
        }
        taramaVideolari[v.id] = v;
      }
    }

    takip.asama = "ajan (konu)";
    this.asamaDegistir(kimlik, "dogrulama", tahminler, "ajan", "konu bulma için ajan başlıyor");
    const oturum = this.varOlan(kimlik).oturum;
    const { cikti, oturum: yeniOturum } = await this.ajanCalistir(
      kimlik,
      "konu",
      { oyun, tur: { anahtar, ad: turAdi, aciklama: turAciklamasi }, tarama },
      KonuCiktisiSemasi,
      oturum,
      sinyal,
    );
    this.yaz({ ...this.varOlan(kimlik), oturum: yeniOturum });
    this.olay(kimlik, "ajan", `konu bulma için ajan bitti: ${cikti.konular.length} konu önerdi`);
    kontrol();

    takip.asama = "video sorgusu";
    this.olay(kimlik, "motor", "önerilen videolar sorgulanıyor");
    const mevcut = this.mevcutDogrulama(kuyrukDizini);
    const sonuc = await adaylariKur({
      oyun,
      tur: anahtar,
      cikti,
      kaynak: this.b.kaynakUret(taramaVideolari),
      kimlik: async (baslik) => {
        const r = await motor.kimlik(oyun.ad, baslik);
        if (r.aday === undefined) throw new Error("aday kimliği dönmedi");
        return r.aday;
      },
      azamiSure: AZAMI_SURE,
      karaListe: this.b.ayar.kara_liste,
      mevcut,
    });
    this.olay(
      kimlik,
      "motor",
      `video sorgusu bitti: ${sonuc.satirlar.length} aday, ${sonuc.reddedilen.length} reddedilen` + (sonuc.notlar.length > 0 ? `, ${sonuc.notlar.length} video atıldı` : ""),
    );
    kontrol();

    let dogrulama: Awaited<ReturnType<Motor["dogrula"]>> = [];
    if (sonuc.satirlar.length > 0) {
      takip.asama = "doğrulama";
      this.olay(kimlik, "motor", "adaylar doğrulanıyor");
      const dosya = this.taramaDosyasiYaz(kuyrukDizini, sonuc.satirlar);
      dogrulama = await motor.dogrula(oyun, dosya, sonuc.ekKaynak, sinyal);
    }
    kontrol();
    takip.asama = "sıralama";
    this.asamaDegistir(kimlik, "siralama", tahminler, "motor", "konular sıralanıyor");
    const kartlar = kartlariKur(sonuc.satirlar, dogrulama, cikti, sonuc.kimlikler);
    if (sonuc.satirlar.length > 0) {
      this.olay(kimlik, "motor", `doğrulama bitti: ${kartlar.filter((c) => c.tiklanabilir).length}/${kartlar.length} konu seçilebilir`);
    }
    this.yaz({
      ...this.varOlan(kimlik), durum: "konu_bekliyor", konular: kartlar, reddedilen: sonuc.reddedilen, hata: null,
      kesif_asamasi: null, kalan_sure_tahmini_ms: null,
    });
    this.olay(kimlik, "durum", KONU_BEKLENIYOR);
  }

  private mevcutDogrulama(kuyrukDizini: string): Record<string, { durum: string }> {
    const yol = path.join(kuyrukDizini, "dogrulama.json");
    let ham: string;
    try {
      ham = fs.readFileSync(yol, "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return {};
      throw new Error("dogrulama.json okunamadı");
    }
    // Okunamayan kayıt sessizce {} sayılmaz: daha önce kullanılmış bir konu yeniden önerilebilirdi.
    let j: Record<string, unknown>;
    try {
      j = z.record(z.string(), z.unknown()).parse(JSON.parse(ham));
    } catch {
      throw new Error("dogrulama.json okunamadı"); // dosya parçası iletiye sızmasın
    }
    const sonuc: Record<string, { durum: string }> = {};
    for (const [id, kayit] of Object.entries(j)) {
      const durum = typeof kayit === "object" && kayit !== null ? (kayit as { durum?: unknown }).durum : undefined;
      if (typeof durum === "string") sonuc[id] = { durum };
    }
    return sonuc;
  }

  private taramaDosyasiYaz(kuyrukDizini: string, satirlar: TaramaSatiri[]): string {
    fs.mkdirSync(kuyrukDizini, { recursive: true });
    const damga = zamanDamgasi((this.b.saat ?? (() => new Date()))());
    const icerik = satirlar.map((s) => JSON.stringify(s) + "\n").join("");
    for (let n = 1; ; n++) {
      const yol = path.join(kuyrukDizini, `tarama-${damga}-arayuz${n > 1 ? `-${n}` : ""}.jsonl`);
      try {
        fs.writeFileSync(yol, icerik, { flag: "wx" });
        return yol;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "EEXIST" || n > 50) throw e;
      }
    }
  }
}
