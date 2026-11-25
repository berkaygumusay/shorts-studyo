// `GET /api/is/:ad/sureler` (docs/api-v3.md 4.2): iş kaydındaki isteğe bağlı `adim_sureleri` dizisinden, salt okunur.
// Alan tipi `tipler.ts`'te başka yerde tanımlanır; burada kendi şemamızla güvenli ayrıştırılır (bozuk girdi atlanır).
import { z } from "zod";
import { ADIMLAR } from "./tipler.js";

export type SureSatiri = { adim: string; deneme: number; baslangic: string; bitis: string | null; sure_ms: number | null; sonuc: string };
export type Tahmin = { adim: string; ortanca_ms: number; ornek: number };
export type Sureler = { adimlar: SureSatiri[]; toplam_ms: number; tahmin: Tahmin[] };

export const SURE_SATIRI_AZAMI = 500;

const Girdi = z.object({
  adim: z.string(),
  baslangic: z.string(),
  bitis: z.string().nullable().optional(),
  sure_ms: z.number().nullable().optional(),
  sonuc: z.string(),
});

const AdimAdlari: ReadonlySet<string> = new Set(ADIMLAR);

function zaman(s: string): number {
  return Date.parse(s);
}

/** Kayıttaki ham `adim_sureleri` (bilinmeyen tür/bozuk öğe olabilir) → temiz dizi; alan yoksa boş. */
function ayikla(kayit: unknown): { adim: string; baslangic: string; bitis: string | null; sure_ms: number | null; sonuc: string }[] {
  if (kayit === null || typeof kayit !== "object") return [];
  const ham = (kayit as { adim_sureleri?: unknown }).adim_sureleri;
  if (!Array.isArray(ham)) return [];
  const cikti: { adim: string; baslangic: string; bitis: string | null; sure_ms: number | null; sonuc: string }[] = [];
  for (const e of ham.slice(0, SURE_SATIRI_AZAMI)) {
    const s = Girdi.safeParse(e);
    if (!s.success || !AdimAdlari.has(s.data.adim) || Number.isNaN(zaman(s.data.baslangic))) continue;
    const { adim, baslangic, sonuc } = s.data;
    let bitis: string | null = s.data.bitis ?? null;
    let sure: number | null = s.data.sure_ms ?? null;
    if (sonuc === "suruyor") {
      bitis = null;
      sure = null; // sürerken ölçüm yoktur (uydurma süre dönmez)
    } else {
      if (bitis !== null && Number.isNaN(zaman(bitis))) bitis = null;
      if (sure !== null && (!Number.isFinite(sure) || sure < 0)) sure = null;
      if (sure === null && bitis !== null) {
        const f = zaman(bitis) - zaman(baslangic);
        if (f >= 0) sure = f;
      }
    }
    cikti.push({ adim, baslangic, bitis, sure_ms: sure === null ? null : Math.round(sure), sonuc });
  }
  return cikti;
}

function ortanca(d: number[]): number {
  const s = [...d].sort((a, b) => a - b);
  const o = s.length >> 1;
  return Math.round(s.length % 2 === 1 ? s[o]! : (s[o - 1]! + s[o]!) / 2);
}

/** `kayit`: bu işin güncel kaydı; `digerleri`: bu bilgisayardaki diğer okunabilir işlerin kayıtları. */
export function surelerOlustur(kayit: unknown, digerleri: Iterable<unknown>): Sureler {
  const sayac = new Map<string, number>();
  const adimlar: SureSatiri[] = ayikla(kayit).map((e) => {
    const deneme = (sayac.get(e.adim) ?? 0) + 1;
    sayac.set(e.adim, deneme);
    return { adim: e.adim, deneme, baslangic: e.baslangic, bitis: e.bitis, sure_ms: e.sure_ms, sonuc: e.sonuc };
  });
  const toplam = adimlar.reduce((t, e) => t + (e.sure_ms ?? 0), 0);

  const olcumler = new Map<string, number[]>();
  for (const diger of digerleri) {
    for (const e of ayikla(diger)) {
      if (e.sonuc !== "bitti" || e.sure_ms === null) continue;
      const l = olcumler.get(e.adim) ?? [];
      l.push(e.sure_ms);
      olcumler.set(e.adim, l);
    }
  }
  const tahmin: Tahmin[] = [];
  for (const adim of ADIMLAR) {
    const l = olcumler.get(adim);
    if (l !== undefined && l.length > 0) tahmin.push({ adim, ortanca_ms: ortanca(l), ornek: l.length });
  }
  return { adimlar, toplam_ms: toplam, tahmin };
}
