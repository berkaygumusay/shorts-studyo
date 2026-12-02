import { Cakisma } from "./hatalar.js";
import type { Kokler } from "./yollar.js";
import type { Olay } from "./tipler.js";
import { kesifOlayEkle, olayEkle } from "./durum.js";

export type Serit = "ajan" | "motor";
type OnKosuGovdesi = (sinyal: AbortSignal) => Promise<"duraklat" | "bitti">;
type GirisSecenekleri = { onKosu?: OnKosuGovdesi; tasima?: () => void };
type Giris = {
  etiket: string;
  calistir: (sinyal: AbortSignal) => Promise<unknown>;
  onKosu?: OnKosuGovdesi;
  tasima?: () => void;
  onKosuYapildi?: true;
  coz: (d: unknown) => void;
  red: (h: unknown) => void;
};

// Korunan köklere yazan her şey ana yuvadan geçer. Ajan sırasında açılan ön koşu
// yuvasındaki gövde bu köklere yazamaz.
// Not: hiç sonlanmayan bir `is` sırayı bilerek tıkar; çağıranlar iptal edilebilir
// (AbortSignal'i izleyen) iş verir. Sinyali izlemeyen iş bitene kadar sırada kalır.
export class Sira {
  private bekleyen: Giris[] = [];
  private calisiyor: { etiket: string; denetci: AbortController; ajanda: boolean; tasiniyor: boolean } | null = null;
  private onKosu: { etiket: string; denetci: AbortController; tamamlandi: Promise<void> } | null = null;
  private bosBekleyenler: Array<() => void> = [];

  constructor(private readonly secenekler: { onKosuAcik?: () => boolean } = {}) {}

  /**
   * `is` bir önceden iptal edilmiş sinyal alabilir (sırada beklerken `iptal` edilmiş ya da kapanış başlamış olabilir):
   * önce `sinyal.aborted` denetle.
   */
  ekle<T>(etiket: string, is: (sinyal: AbortSignal) => Promise<T>, secenekler: GirisSecenekleri = {}): Promise<T> {
    return new Promise<T>((coz, red) => {
      this.bekleyen.push({ etiket, calistir: is, ...secenekler, coz: coz as (d: unknown) => void, red });
      this.ilerle();
    });
  }

  // Ana gövde ajan adımından çıkarken motor yuvasının boşalmasını bekler.
  ajanda(acik: boolean): Promise<void> | undefined {
    if (this.calisiyor === null) return;
    this.calisiyor.ajanda = acik;
    if (acik) this.onKosuyuBaslat();
    else return this.onKosu?.tamamlandi;
  }

  bekleyenler(): string[] {
    return this.bekleyen.map((g) => g.etiket);
  }

  calisan(): string | null {
    return this.calisiyor?.etiket ?? null;
  }

  calisanlar(): { etiket: string; serit: Serit }[] {
    const sonuc: { etiket: string; serit: Serit }[] = [];
    if (this.calisiyor !== null) {
      sonuc.push({ etiket: this.calisiyor.etiket, serit: this.calisiyor.ajanda ? "ajan" : "motor" });
    }
    if (this.onKosu !== null) sonuc.push({ etiket: this.onKosu.etiket, serit: "motor" });
    return sonuc;
  }

  onKosuDurumu(etiket: string): "calisiyor" | "sirada" | null {
    if (this.onKosu?.etiket === etiket) return "calisiyor";
    if (this.calisiyor?.etiket === etiket && this.calisiyor.tasiniyor) return "sirada";
    return this.bekleyen.some((g) => g.etiket === etiket && g.onKosuYapildi) ? "sirada" : null;
  }

  sirala(etiketler: readonly string[]): void {
    const degisti = () => new Cakisma("bekleyen kuyruk değişti", "kuyruk_degisti");
    if (etiketler.length !== this.bekleyen.length) throw degisti();

    // Aynı etiketi taşıyan girişler (örn. muzik:al) kendi aralarındaki sırayı korur.
    const gruplar = new Map<string, Giris[]>();
    for (let i = this.bekleyen.length - 1; i >= 0; i--) {
      const g = this.bekleyen[i]!;
      const grup = gruplar.get(g.etiket) ?? [];
      grup.push(g);
      gruplar.set(g.etiket, grup);
    }
    const sirali = etiketler.map((etiket) => {
      const g = gruplar.get(etiket)?.pop();
      if (g === undefined) throw degisti();
      return g;
    });
    if (this.bekleyen[0]?.onKosuYapildi && sirali[0] !== this.bekleyen[0]) throw degisti();
    this.bekleyen = sirali;
    this.ilerle();
  }

  // Bekleyen aynı etiketlilerin HEPSİ düşer (Durdur, sıradaki devam girişiyle aşılamasın);
  // çalışan etiketle eşleşiyorsa sinyali de iptal edilir.
  iptal(etiket: string, sadeceBekleyen = false): boolean {
    let oldu = false;
    if (!sadeceBekleyen && this.calisiyor?.etiket === etiket) {
      this.calisiyor.denetci.abort();
      oldu = true;
    }
    if (!sadeceBekleyen && this.onKosu?.etiket === etiket) {
      this.onKosu.denetci.abort();
      oldu = true;
    }
    const giden = this.bekleyen.filter((g) => g.etiket === etiket);
    if (giden.length > 0) {
      this.bekleyen = this.bekleyen.filter((g) => g.etiket !== etiket);
      for (const g of giden) g.red(new Cakisma("iptal edildi"));
      oldu = true;
      this.ilerle();
    }
    return oldu;
  }

  // Çalışan ve bekleyen kalmayınca çözülür (testler ve kapanış için).
  bosalt(): Promise<void> {
    if (this.calisiyor === null && this.onKosu === null && this.bekleyen.length === 0) return Promise.resolve();
    return new Promise<void>((coz) => this.bosBekleyenler.push(coz));
  }

  private onKosuyuBaslat(): void {
    if (this.calisiyor?.ajanda !== true || this.calisiyor.denetci.signal.aborted || this.onKosu !== null) return;
    const giris = this.bekleyen[0];
    const onKosu = giris?.onKosu;
    if (giris === undefined || onKosu === undefined || giris.onKosuYapildi || !giris.etiket.startsWith("is:")) return;
    if (this.secenekler.onKosuAcik?.() !== true) return;

    this.bekleyen.shift();
    const denetci = new AbortController();
    const { signal } = denetci;
    const tamamlandi = Promise.resolve().then(async () => {
      try {
        if (!signal.aborted) await onKosu(signal);
        if (signal.aborted) {
          giris.red(new Cakisma("iptal edildi"));
        } else {
          // Her iki sonuçta da asıl gövde ana sıradan geçer.
          giris.onKosuYapildi = true;
          this.bekleyen.unshift(giris);
        }
      } catch (h) {
        giris.red(signal.aborted ? new Cakisma("iptal edildi") : h);
      } finally {
        this.onKosu = null;
        this.ilerle();
      }
    });
    this.onKosu = { etiket: giris.etiket, denetci, tamamlandi };
  }

  private ilerle(): void {
    if (this.onKosu !== null) return;
    if (this.calisiyor !== null) {
      this.onKosuyuBaslat();
      return;
    }
    const giris = this.bekleyen.shift();
    if (giris === undefined) {
      const bekleyenler = this.bosBekleyenler;
      this.bosBekleyenler = [];
      for (const c of bekleyenler) c();
      return;
    }
    const denetci = new AbortController();
    // Giriş çalışmaya adanır (calisan() hemen bildirir, bekleyenler() içermez) ama `is`
    // bir mikro görevde başlar: `ekle` dönmeden `is`'in hiçbir satırı çalışmaz.
    const calisan = { etiket: giris.etiket, denetci, ajanda: false, tasiniyor: giris.onKosuYapildi === true && giris.tasima !== undefined };
    this.calisiyor = calisan;
    queueMicrotask(() => {
      let sonuc: Promise<unknown>;
      try {
        try {
          if (calisan.tasiniyor && !denetci.signal.aborted) giris.tasima?.();
        } finally {
          calisan.tasiniyor = false;
        }
        sonuc = Promise.resolve(giris.calistir(denetci.signal));
      } catch (h) {
        sonuc = Promise.reject(h);
      }
      // Durum, sonraki giriş başlamadan ve söz çözülmeden ÖNCE temizlenir.
      sonuc.then(
        (d) => {
          this.calisiyor = null;
          giris.coz(d);
          this.ilerle();
        },
        (h) => {
          this.calisiyor = null;
          giris.red(h);
          this.ilerle();
        },
      );
    });
  }
}

// Çift tıklamayı kesen eşzamanlı bellek içi kilit; await'ten ÖNCE çağrılmalı.
export class Rezervasyon {
  private tutulan = new Set<string>();

  al(anahtar: string): boolean {
    if (this.tutulan.has(anahtar)) return false;
    this.tutulan.add(anahtar);
    return true;
  }

  birak(anahtar: string): void {
    this.tutulan.delete(anahtar);
  }
}

/** Bellekteki kayıtları diske boşaltan kısa sıra girdilerinin etiket öneki (iş koşusu değildir). */
export const YAZ_ONEKI = "yaz:";

export const isKanali = (ad: string): string => `is:${ad}`;
export const kesifKanali = (kimlik: string): string => `kesif:${kimlik}`;
// İş günlüğü 1'den başlar. JSON'dan imleç okuyan istemciler de bu değeri ilerleme saymaz.
export const NUMARASIZ_OLAY = 0;

type CanliBildirim = { k: Kokler; olay: Olay };
type CanliPencere = {
  bitis: number;
  zamanlayici: NodeJS.Timeout;
  bekleyen?: CanliBildirim;
  renderSonu?: CanliBildirim;
};

export class OlayYayini {
  private aboneler = new Map<string, Set<(o: Olay) => void>>();
  private onKosuKokleri = new WeakSet<Kokler>();
  private canliPencereler = new Map<string, CanliPencere>();
  private onKosuKareKokleri = new Map<string, Kokler>();

  constructor(private readonly canliSaat: () => number = () => performance.now()) {}

  onKosuKokunuIsaretle(k: Kokler): void {
    this.onKosuKokleri.add(k);
  }

  isOlayiYayinla(k: Kokler, ad: string, olay: Olay): void {
    this.yayinla(isKanali(ad), this.onKosuKokleri.has(k) ? { ...olay, sira: NUMARASIZ_OLAY } : olay);
  }

  canliIsOlayi(k: Kokler, ad: string, olay: Omit<Olay, "sira" | "zaman">, zaman: Date): boolean {
    const ms = this.canliSaat();
    const bildirim = { k, olay: { ...olay, sira: NUMARASIZ_OLAY, zaman: zaman.toISOString() } };
    const pencere = this.canliPencereler.get(ad);
    if (pencere !== undefined) {
      if (ms < pencere.bitis) {
        // Kontrol hemen başlayabilir. İlk kontrol bildirimi render'ın son yüzde 100'ünü ezmesin.
        if (olay.adim === "kur" && olay.ilerleme?.yuzde === 100) {
          pencere.renderSonu = bildirim;
          pencere.bekleyen = undefined;
        } else {
          pencere.bekleyen = bildirim;
        }
        return false;
      }
      clearTimeout(pencere.zamanlayici);
      if (pencere.renderSonu !== undefined) {
        this.canliYayinla(ad, pencere.renderSonu, ms, bildirim);
        return false;
      }
    }
    this.canliYayinla(ad, bildirim, ms);
    return true;
  }

  private canliYayinla(ad: string, { k, olay }: CanliBildirim, ms: number, bekleyen?: CanliBildirim): void {
    const zamanlayici = setTimeout(() => {
      const pencere = this.canliPencereler.get(ad);
      this.canliPencereler.delete(ad);
      if (pencere?.renderSonu !== undefined) {
        this.canliYayinla(ad, pencere.renderSonu, this.canliSaat(), pencere.bekleyen);
      } else if (pencere?.bekleyen !== undefined) {
        this.canliYayinla(ad, pencere.bekleyen, this.canliSaat());
      }
    }, 1000);
    zamanlayici.unref();
    this.canliPencereler.set(ad, { bitis: ms + 1000, zamanlayici, bekleyen });
    if (olay.ek?.cesit === "son_kare" && this.onKosuKokleri.has(k)) this.onKosuKareKokleri.set(ad, k);
    this.yayinla(isKanali(ad), olay);
  }

  onKosuKareKoku(ad: string): Kokler | undefined {
    return this.onKosuKareKokleri.get(ad);
  }

  onKosuKaresiniBirak(k: Kokler, ad: string): void {
    if (this.onKosuKareKokleri.get(ad) === k) this.onKosuKareKokleri.delete(ad);
    const pencere = this.canliPencereler.get(ad);
    for (const bildirim of [pencere?.bekleyen, pencere?.renderSonu]) {
      if (bildirim?.k === k && bildirim.olay.ek?.cesit === "son_kare") delete bildirim.olay.ek;
    }
  }

  yayinla(kanal: string, olay: Olay): void {
    const kume = this.aboneler.get(kanal);
    if (kume === undefined) return;
    // Not: yayın sırasında çıkan abone, o an dağıtılan olayı yine de alabilir.
    for (const f of [...kume]) {
      try {
        f(olay);
      } catch {
        // Kötü bir abone diğerlerini ve yayıncıyı etkilemez; yük (olay) asla yazılmaz.
        console.warn(`olay abonesi hata fırlattı (kanal: ${kanal})`);
      }
    }
  }

  abone(kanal: string, f: (o: Olay) => void): () => void {
    let kume = this.aboneler.get(kanal);
    if (kume === undefined) {
      kume = new Set();
      this.aboneler.set(kanal, kume);
    }
    // Aynı fonksiyon iki kez eklenebilsin diye her abonelik kendi sarmalayıcısını alır.
    const kayit = (o: Olay): void => f(o);
    kume.add(kayit);
    return () => {
      const k = this.aboneler.get(kanal);
      if (k === undefined) return;
      k.delete(kayit);
      if (k.size === 0) this.aboneler.delete(kanal);
    };
  }

  aboneSayisi(kanal: string): number {
    return this.aboneler.get(kanal)?.size ?? 0;
  }
}

export function kaydetVeYayinla(
  k: Kokler,
  yayin: OlayYayini,
  ad: string,
  olay: Omit<Olay, "sira" | "zaman">,
): Olay {
  const kayitli = olayEkle(k, ad, olay);
  yayin.isOlayiYayinla(k, ad, kayitli);
  return kayitli;
}

export function kesifKaydetVeYayinla(
  k: Kokler,
  yayin: OlayYayini,
  kimlik: string,
  olay: Omit<Olay, "sira" | "zaman">,
  saat?: () => Date,
): Olay {
  const kayitli = kesifOlayEkle(k, kimlik, olay, saat);
  yayin.yayinla(kesifKanali(kimlik), kayitli);
  return kayitli;
}
