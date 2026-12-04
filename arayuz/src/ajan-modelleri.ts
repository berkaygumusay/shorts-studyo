import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { AjanAsamasi } from "./ajan.js";
import { duzDosyaOku } from "./duz-dosya.js";
import { GecersizGirdi } from "./hatalar.js";
import { YAZ_ONEKI, type Sira } from "./sira.js";

export const MODELLER = [
  { kimlik: "claude-opus-5-5", ad: "Claude Opus 5.5" },
  { kimlik: "claude-sonnet-5-5", ad: "Claude Sonnet 5.5" },
  { kimlik: "claude-haiku-5-5", ad: "Claude Haiku 5.5" },
] as const;

export const VARSAYILAN_GENEL = "claude-opus-5-5";
export const MODEL_KAYDI_ADI = ".arayuz-ajan.json";

export const ASAMA_ADLARI: Record<AjanAsamasi, string> = {
  tur: "Tür önerisi",
  konu: "Konu bulma",
  metin: "Metin yazımı",
  metin_duzelt: "Metin düzeltme",
  metin_denetle: "Metin denetimi",
  yayin_oner: "Yayın önerileri",
  kurgu: "Kurgu",
  kurgu_duzelt: "Kurgu düzeltme",
  kurgu_bak: "Son bakış",
  bid_oner: "BID etkinlik önerisi",
  bid_arastirma: "BID bölüm araştırması",
  bid_seri: "BID seri planı",
  bid_stil: "BID stil önerileri",
  bid_sahne: "BID sahne kodu",
  bid_metin: "BID bölüm metni",
  pa_arastirma: "PA şarkı araştırması",
  pa_stil: "PA stil önerileri",
  pa_metin: "PA bölüm metni",
  pa_sahne: "PA sahne kodu",
  pa_yayin: "PA yayın metni",
  pa_dogrula: "PA bağımsız doğrulama",
};

const ASAMALAR = Object.keys(ASAMA_ADLARI) as AjanAsamasi[];
const ACILIS_UYARISI = "ajan model kaydı okunamadı; varsayılanlar kullanılıyor";
const ETIKET = `${YAZ_ONEKI}ajan-modelleri`;

export type ModelDurumu = {
  modeller: { kimlik: string; ad: string }[];
  genel: string;
  asamalar: Record<AjanAsamasi, string | null>;
  asama_adlari: Record<AjanAsamasi, string>;
  gecerli: Record<AjanAsamasi, string>;
};

const kimlikMi = (s: string): boolean => MODELLER.some((m) => m.kimlik === s);
const modelSemasi = z.string().refine(kimlikMi);
const KayitSemasi = z.strictObject({
  genel: modelSemasi,
  asamalar: z.strictObject(Object.fromEntries(ASAMALAR.map((a) => [a, modelSemasi.optional()])) as Record<AjanAsamasi, z.ZodOptional<z.ZodString>>),
});

const kes = (s: string): string => s.slice(0, 64);

/**
 * Ajanın model seçimi: bir genel model + aşama başına isteğe bağlı üstüne yazma. Okuma her zaman bellekten.
 * Kayıt `<isler>/.arayuz-ajan.json`; `isler` bütünlük kapısıyla korunduğundan koşu sürerken yazılmaz, sıra boşalınca yazılır.
 */
export class AjanModelleri {
  readonly acilisUyarisi: string | null;
  private genel = VARSAYILAN_GENEL;
  private asamalar: Record<AjanAsamasi, string | null> = Object.fromEntries(ASAMALAR.map((a) => [a, null])) as Record<AjanAsamasi, string | null>;
  private yazilmamis = false;
  private bekliyor = false;
  private readonly yol: string;

  constructor(private readonly o: { isler: string; sira: Pick<Sira, "calisan" | "ekle"> }) {
    this.yol = path.join(o.isler, MODEL_KAYDI_ADI);
    this.acilisUyarisi = this.oku() ? null : ACILIS_UYARISI;
  }

  private oku(): boolean {
    const r = duzDosyaOku(this.yol);
    if (r.tur === "yok") return true;
    if (r.tur === "baska") return false;
    try {
      const s = KayitSemasi.safeParse(JSON.parse(r.bytes.toString("utf8")));
      if (!s.success) return false;
      this.genel = s.data.genel;
      for (const a of ASAMALAR) this.asamalar[a] = s.data.asamalar[a] ?? null;
      return true;
    } catch {
      return false;
    }
  }

  durum(): ModelDurumu {
    return {
      modeller: MODELLER.map((m) => ({ kimlik: m.kimlik, ad: m.ad })),
      genel: this.genel,
      asamalar: { ...this.asamalar },
      asama_adlari: { ...ASAMA_ADLARI },
      gecerli: Object.fromEntries(ASAMALAR.map((a) => [a, this.coz(a)])) as Record<AjanAsamasi, string>,
    };
  }

  coz(asama: AjanAsamasi): string {
    return this.asamalar[asama] ?? this.genel;
  }

  ayarla(d: { genel?: string; asamalar?: Record<string, string | null> }): ModelDurumu {
    if (d.genel !== undefined && !kimlikMi(d.genel)) throw new GecersizGirdi(`bilinmeyen model: ${kes(d.genel)}`);
    for (const [a, m] of Object.entries(d.asamalar ?? {})) {
      if (!(ASAMALAR as string[]).includes(a)) throw new GecersizGirdi(`bilinmeyen aşama: ${kes(a)}`);
      if (m !== null && !kimlikMi(m)) throw new GecersizGirdi(`bilinmeyen model: ${kes(m)}`);
    }
    if (d.genel !== undefined) this.genel = d.genel;
    for (const [a, m] of Object.entries(d.asamalar ?? {})) this.asamalar[a as AjanAsamasi] = m;
    this.yazilmamis = true;
    if (this.o.sira.calisan() === null) {
      this.bosalt();
    } else if (!this.bekliyor) {
      // Sıra meşgul: kapı yazımı ihlal sayardı; kayıt sıra sırası gelince yazılır (tek bekleyen yeter).
      this.bekliyor = true;
      this.o.sira
        .ekle(ETIKET, async () => {
          this.bekliyor = false;
          this.bosalt();
        })
        .catch(() => {
          this.bekliyor = false;
        });
    }
    return this.durum();
  }

  /** Yazım hatası belleği bozmaz; kayıt sonraki `ayarla`da yeniden denenir. */
  private bosalt(): void {
    if (!this.yazilmamis) return;
    const icerik = JSON.stringify({ genel: this.genel, asamalar: Object.fromEntries(ASAMALAR.filter((a) => this.asamalar[a] !== null).map((a) => [a, this.asamalar[a]])) });
    const gecici = `${this.yol}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.mkdirSync(this.o.isler, { recursive: true });
      fs.writeFileSync(gecici, icerik, { flag: "wx" });
      fs.renameSync(gecici, this.yol);
      this.yazilmamis = false;
    } catch {
      try {
        fs.rmSync(gecici, { force: true });
      } catch {
        /* geçici dosya zaten yok */
      }
    }
  }
}
