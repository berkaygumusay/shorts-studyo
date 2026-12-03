import { z } from "zod";
import { PaketHashtag } from "../dondur.js";
import { goreliYolGecerli } from "../yollar.js";
import { bolumJsonOku } from "./araclar.js";
import type { AnimasyonKanali } from "./bolumler.js";
import type { Anlatim, Olgular } from "./semalar.js";

const Profil = z.object({
  ciktilar: z.array(z.object({ ad: z.enum(["youtube", "instagram"]), muzik: z.boolean() })).min(1)
    .refine((ciktilar) => new Set(ciktilar.map(({ ad }) => ad)).size === ciktilar.length),
});

export const BolumPaketi = z.strictObject({
  platformlar: z.strictObject({
    youtube: z.literal("publish/youtube.mp4").optional(),
    instagram: z.literal("publish/instagram.mp4").optional(),
  }),
  kapak: z.literal("publish/cover.jpg"),
  baslik: z.string().min(1).max(100), // §4.20: YouTube başlığı en çok 100 karakter
  aciklama: z.string(),
  hashtag: z.array(PaketHashtag).max(15),
});
export type BolumPaketi = z.infer<typeof BolumPaketi>;

export function ciktilar(depo: string, kanal: AnimasyonKanali) {
  const yol = kanal.animasyon.profil;
  if (!goreliYolGecerli(yol)) throw new Error("kanal profil yolu geçersiz");
  return Profil.parse(bolumJsonOku(depo, yol)).ciktilar;
}

export function paketOlustur(
  cikti: ReturnType<typeof ciktilar>, anlatim: z.infer<typeof Anlatim>,
  olgular: z.infer<typeof Olgular>, kanal: AnimasyonKanali, konu: string,
): BolumPaketi {
  const ozet = anlatim.lines.map(({ text }) => text).join(" ").slice(0, 400).trim();
  const kaynaklar = new Set(olgular.flatMap(({ sources }) => sources.map(({ url }) => url)));
  let aciklama = ozet;
  if (kaynaklar.size > 0) {
    aciklama += kanal.dil === "tr" ? "\n\nKaynaklar" : "\n\nSources";
    for (const url of kaynaklar) {
      if (aciklama.length + url.length + 3 <= 5000) aciklama += "\n- " + url;
    }
  }
  const etiket = "#" + konu.normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "").slice(0, 39);
  const sabit = kanal.yayin.sabit_hashtag.filter((deger): deger is string => typeof deger === "string" && deger.toLowerCase() !== etiket.toLowerCase());
  const hashtag = PaketHashtag.safeParse(etiket).success ? [...sabit.slice(0, 14), etiket] : sabit.slice(0, 15);
  return BolumPaketi.parse({
    platformlar: Object.fromEntries(cikti.map(({ ad }) => [ad, `publish/${ad}.mp4`])),
    kapak: "publish/cover.jpg", baslik: anlatim.baslik, aciklama, hashtag: [...new Set(hashtag)],
  });
}
