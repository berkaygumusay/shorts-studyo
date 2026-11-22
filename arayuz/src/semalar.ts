import { z } from "zod";
import { OyunSemasi } from "./tipler.js";

export const TurCiktisiSemasi = z
  .object({
    oyun: OyunSemasi.nullable(),
    belirsiz: z.array(z.object({ ad: z.string(), aciklama: z.string() })),
    turler: z.array(z.object({ anahtar: z.string(), aciklama: z.string() })),
  })
  .refine((t) => t.oyun !== null || t.belirsiz.length > 0, {
    message: "oyun belirsizse en az bir aday (belirsiz) verilmeli",
    path: ["belirsiz"],
  });
export type TurCiktisi = z.infer<typeof TurCiktisiSemasi>;

export const KonuCiktisiSemasi = z.object({
  konular: z.array(
    z.object({
      baslik: z.string().min(1),
      aciklama: z.string().min(20).max(400),
      video_idler: z.array(z.string().regex(/^[A-Za-z0-9_-]{11}$/)).min(1),
      ek_kaynaklar: z.array(z.string().regex(/^https:\/\/\S+$/)),
      surprizbozan: z.boolean(),
      onerilen: z.boolean(),
    }),
  ).min(1),
});
export type KonuCiktisi = z.infer<typeof KonuCiktisiSemasi>;

export const MetinCiktisiSemasi = z
  .object({
    goruntu_yetersiz: z.object({ neden: z.string() }).nullable(),
    metin: z.string(),
    iddialar: z.array(
      z.object({
        iddia: z.string(),
        kaynak: z.string().nullable(),
        zaman: z.number().min(0).nullable(),
        durum: z.enum(["kanit", "bilinmiyor"]),
      }),
    ),
    kanca_varyantlari: z.array(z.string()),
  })
  .superRefine((m, ctx) => {
    if (m.goruntu_yetersiz !== null) return;
    if (m.metin.trim() === "") {
      ctx.addIssue({ code: "custom", message: "görüntü yeterliyse metin boş olamaz", path: ["metin"] });
    }
    if (m.kanca_varyantlari.length !== 3) {
      ctx.addIssue({ code: "custom", message: "tam 3 kanca varyantı gerekir", path: ["kanca_varyantlari"] });
    }
  });
export type MetinCiktisi = z.infer<typeof MetinCiktisiSemasi>;

export const MetinDenetimiSemasi = z.object({
  dayanaksiz: z.array(z.object({ cumle: z.string(), neden: z.string() })),
});
export type MetinDenetimi = z.infer<typeof MetinDenetimiSemasi>;

export const KurguCiktisiSemasi = z.object({
  metin_degismeli: z.object({ neden: z.string() }).nullable(),
  ozet: z.string(),
  emin_olunmayan_kareler: z.array(z.object({ zaman: z.number().min(0), neden: z.string() })),
});
export type KurguCiktisi = z.infer<typeof KurguCiktisiSemasi>;
