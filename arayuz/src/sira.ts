import { Cakisma } from "./hatalar.js";
import type { Kokler } from "./yollar.js";
import type { Olay } from "./tipler.js";
import { kesifOlayEkle, olayEkle } from "./durum.js";

type Giris = {
  etiket: string;
  calistir: (sinyal: AbortSignal) => Promise<unknown>;
  coz: (d: unknown) => void;
  red: (h: unknown) => void;
};

// Yazan HER ŞEY bu tek sıradan geçer: bütünlük kapısı ajan çalışırken dosya
// ağacının anlık görüntüsünü alır, eşzamanlı başka bir yazım yanlış alarm üretirdi.
// Not: hiç sonlanmayan bir `is` sırayı bilerek tıkar; çağıranlar iptal edilebilir
// (AbortSignal'i izleyen) iş verir. Sinyali izlemeyen iş bitene kadar sırada kalır.
export class Sira {
  private bekleyen: Giris[] = [];
  private calisiyor: { etiket: string; denetci: AbortController } | null = null;
  private bosBekleyenler: Array<() => void> = [];

  /**
   * `is` bir önceden iptal edilmiş sinyal alabilir (sırada beklerken `iptal` edilmiş ya da kapanış başlamış olabilir):
   * önce `sinyal.aborted` denetle.
   */
  ekle<T>(etiket: string, is: (sinyal: AbortSignal) => Promise<T>): Promise<T> {
    return new Promise<T>((coz, red) => {
      this.bekleyen.push({ etiket, calistir: is, coz: coz as (d: unknown) => void, red });
      this.ilerle();
    });
  }

  bekleyenler(): string[] {
    return this.bekleyen.map((g) => g.etiket);
  }

  calisan(): string | null {
    return this.calisiyor?.etiket ?? null;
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
    this.bekleyen = etiketler.map((etiket) => {
      const g = gruplar.get(etiket)?.pop();
      if (g === undefined) throw degisti();
      return g;
    });
  }

  // Bekleyen aynı etiketlilerin HEPSİ düşer (Durdur, sıradaki devam girişiyle aşılamasın);
  // çalışan etiketle eşleşiyorsa sinyali de iptal edilir.
  iptal(etiket: string, sadeceBekleyen = false): boolean {
    let oldu = false;
    if (!sadeceBekleyen && this.calisiyor?.etiket === etiket) {
      this.calisiyor.denetci.abort();
      oldu = true;
    }
    const giden = this.bekleyen.filter((g) => g.etiket === etiket);
    if (giden.length > 0) {
      this.bekleyen = this.bekleyen.filter((g) => g.etiket !== etiket);
      for (const g of giden) g.red(new Cakisma("iptal edildi"));
      oldu = true;
    }
    return oldu;
  }

  // Çalışan ve bekleyen kalmayınca çözülür (testler ve kapanış için).
  bosalt(): Promise<void> {
    if (this.calisiyor === null && this.bekleyen.length === 0) return Promise.resolve();
    return new Promise<void>((coz) => this.bosBekleyenler.push(coz));
  }

  private ilerle(): void {
    if (this.calisiyor !== null) return;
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
    this.calisiyor = { etiket: giris.etiket, denetci };
    queueMicrotask(() => {
      let sonuc: Promise<unknown>;
      try {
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

export class OlayYayini {
  private aboneler = new Map<string, Set<(o: Olay) => void>>();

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
  yayin.yayinla(isKanali(ad), kayitli);
  return kayitli;
}

export function kesifKaydetVeYayinla(
  k: Kokler,
  yayin: OlayYayini,
  kimlik: string,
  olay: Omit<Olay, "sira" | "zaman">,
): Olay {
  const kayitli = kesifOlayEkle(k, kimlik, olay);
  yayin.yayinla(kesifKanali(kimlik), kayitli);
  return kayitli;
}
