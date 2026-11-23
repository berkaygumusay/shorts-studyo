import { join } from "node:path";
import type { z } from "zod";

export type AjanAsamasi = "tur" | "konu" | "metin" | "metin_duzelt" | "metin_denetle" | "kurgu" | "kurgu_duzelt" | "kurgu_bak";

export type AjanIstegi<T> = {
  asama: AjanAsamasi;
  girdi: unknown;
  sema: z.ZodType<T>;
  calismaDizini: string;
  yazilabilir: string[];
  oturum: string | null;
  sinyal: AbortSignal;
  olay: (ileti: string) => void;
};

export type AjanSonucu<T> = { cikti: T; oturum: string | null };

export interface Ajan {
  calistir<T>(i: AjanIstegi<T>): Promise<AjanSonucu<T>>;
}

/** Ajanın yazabileceği yollar: yalnız kurgu aşamalarında işin taslak dizini. */
export function yazilabilirYollar(asama: AjanAsamasi, isDizini: string | null): string[] {
  if ((asama === "kurgu" || asama === "kurgu_duzelt") && isDizini !== null) {
    return [join(isDizini, "taslak")];
  }
  return [];
}
