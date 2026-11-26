import { createHash } from "node:crypto";
import { z } from "zod";

export const YanKosuDurumu = z.enum(["sirada", "calisiyor", "bitti", "hata"]);
export const CekimYenidenSonuc = z.strictObject({
  durum: YanKosuDurumu,
  sira: z.number().int().nonnegative(),
  hata: z.string().nullable(),
});
export type CekimYenidenDurumu = z.infer<typeof CekimYenidenSonuc> | { durum: "yok"; sira: null; hata: null };

export const VaryantKimligi = z.enum(["v-1", "v-2", "v-3"]);
export type VaryantKimligi = z.infer<typeof VaryantKimligi>;
const VaryantKaydi = z.strictObject({
  kimlik: VaryantKimligi,
  kanca: z.string().min(1).max(400),
  durum: YanKosuDurumu,
  sure_sn: z.number().positive().nullable(),
  kontrol: z.strictObject({ gecti: z.boolean(), dusen: z.number().int().nonnegative(), uyari: z.number().int().nonnegative() }).nullable(),
  hata: z.string().nullable(),
  medya: z.string().nullable(),
  olusturma: z.iso.datetime(),
  cekimler_sha: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
export type VaryantKaydi = z.infer<typeof VaryantKaydi>;
export const VaryantDosyasi = z.strictObject({
  ogeler: z.array(VaryantKaydi).max(3).refine((ogeler) => new Set(ogeler.map((o) => o.kimlik)).size === ogeler.length),
});

export const varyantMetni = (kanca: string, govde: string): string => govde ? `${kanca} ${govde}` : kanca;

export function varyantIsAdi(ad: string, kimlik: VaryantKimligi): string {
  if (ad.length + kimlik.length + 1 <= 64) return `${ad}-${kimlik}`;
  const sha = createHash("sha256").update(ad).digest("hex").slice(0, 12);
  return `${ad.slice(0, 47)}-${sha}-${kimlik}`;
}
