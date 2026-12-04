import type { z } from "zod";

export type AjanAsamasi = "tur" | "konu" | "metin" | "metin_duzelt" | "metin_denetle" | "kurgu" | "kurgu_duzelt" | "kurgu_bak" | "yayin_oner"
  | "bid_oner" | "bid_arastirma" | "bid_seri" | "bid_stil" | "bid_sahne" | "bid_metin"
  | "pa_arastirma" | "pa_stil" | "pa_metin" | "pa_dogrula" | "pa_sahne" | "pa_yayin";

export type AsamaSiniri = { azami_tur: number; sure_sn: number; butce_usd: number };
export type AjanSinirlari = Record<AjanAsamasi, AsamaSiniri>;

export type AjanIstegi<T> = {
  asama: AjanAsamasi;
  girdi: unknown;
  sema: z.ZodType<T>;
  calismaDizini: string;
  /** Okunabilir mutlak yollar (gerçek ajan; test sahtesi yok sayabilir). */
  okunur: string[];
  oturum: string | null;
  sinyal: AbortSignal;
  olay: (ileti: string) => void;
};

export type AjanSonucu<T> = { cikti: T; oturum: string | null };

export interface Ajan {
  calistir<T>(i: AjanIstegi<T>): Promise<AjanSonucu<T>>;
}
