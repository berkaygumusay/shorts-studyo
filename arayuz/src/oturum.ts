import { randomBytes, timingSafeEqual } from "node:crypto";

const rastgeleHex = (): string => randomBytes(32).toString("hex");

function esit(a: string, b: string): boolean {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  // Uzunluk farkı zaten sızar (belirteç uzunluğu sabit ve herkesçe bilinir); içerik sabit zamanlı karşılaştırılır.
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Tek kullanımlık belirteç -> oturum çerezi. Belirteç yalnızca bellekte tutulur, hiçbir yere yazılmaz;
 * terminale `ana.ts` bir kez yazar. Değişim bir kez başarılı olur; çerez kaybolsa da belirteç geri gelmez.
 */
export class Oturum {
  /** Süreç başında bir kez üretilir (terminale yazılması için); kabul edilip edilmeyeceği `#bekleyen`e bağlıdır. */
  readonly tekKullanimlik: string;
  #bekleyen: string | null;
  #cerez: string | null = null;
  readonly #rastgele: () => string;

  constructor(rastgele: () => string = rastgeleHex) {
    this.#rastgele = rastgele;
    this.tekKullanimlik = rastgele();
    this.#bekleyen = this.tekKullanimlik;
  }

  /** Belirteç doğruysa çerez değerini üretir ve belirteci geçersiz kılar; aksi halde (ikinci kez dahil) null. */
  degistir(b: string): string | null {
    const bekleyen = this.#bekleyen;
    if (bekleyen === null || typeof b !== "string" || !esit(b, bekleyen)) return null;
    this.#bekleyen = null;
    this.#cerez = this.#rastgele();
    return this.#cerez;
  }

  gecerli(cerez: string | undefined): boolean {
    if (cerez === undefined || this.#cerez === null) return false;
    return esit(cerez, this.#cerez);
  }
}
