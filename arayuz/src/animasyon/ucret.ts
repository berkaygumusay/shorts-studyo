import { z } from "zod";
import { animasyonAraci, aracCiktisi, bolumJsonOku, type AracOrtami } from "./araclar.js";

export const Ucret = z.object({ ucretli_karakter: z.int().nonnegative(), onbellek_karakter: z.int().nonnegative() });
type Ucret = z.infer<typeof Ucret>;
export const UcretTahmini = Ucret.extend({ sha: z.string(), ses: z.string(), dil: z.string() });
export type UcretTahmini = z.infer<typeof UcretTahmini>;
export const SES_EKSIK = "Cartesia ses kimliği kanal tanımında yok";

export async function ucretTahminEt(b: AracOrtami, ep: string, ses: string, dil: string, sinyal: AbortSignal): Promise<Ucret> {
  const sonuc = await animasyonAraci(b, "tts_cartesia.py", ["tahmin", ep, "--voice", ses, "--lang", dil], sinyal);
  const cikti = aracCiktisi("tts_cartesia.py", sonuc);
  const eslesen = /^tahmin: (\d+) ücretli karakter \(önbellekte (\d+)\) · Cartesia ≈ 1 kredi\/karakter\s*$/m.exec(cikti);
  const sayilar = Ucret.safeParse({ ucretli_karakter: Number(eslesen?.[1]), onbellek_karakter: Number(eslesen?.[2]) });
  if (!sayilar.success) throw new Error("tts_cartesia.py geçerli karakter tahmini döndürmedi");
  return sayilar.data;
}

export function ucretYaniti(depo: string, { ucretli_karakter, onbellek_karakter }: Ucret) {
  const ayar = z.object({ seslendir: z.object({ cartesia_karakter_ucreti: z.object({
    deger_1000_karakter: z.number().nonnegative(), para_birimi: z.string().trim().min(1),
  }) }) }).safeParse(bolumJsonOku(depo, "ayar.json")).data?.seslendir.cartesia_karakter_ucreti;
  const deger = ayar ? ucretli_karakter / 1000 * ayar.deger_1000_karakter : null;
  return { ucretli_karakter, onbellek_karakter,
    tahmini_tutar: ayar && deger !== null && Number.isFinite(deger) ? { deger, para_birimi: ayar.para_birimi } : null };
}
