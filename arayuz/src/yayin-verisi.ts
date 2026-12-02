import path from "node:path";
import { z } from "zod";
import { metinKontrol, PaketHashtag } from "./dondur.js";
import { Reddedildi } from "./hatalar.js";
import { jsonOku } from "./yan-kosu.js";

export const YAYIN_SECIM_DOSYASI = "yayin-secim.json";
export const YAYIN_VARYASYON_DOSYASI = "yayin-varyasyonlari.json";

export const GuncelEtiketler = z.array(z.object({
  etiket: PaketHashtag,
  sayi: z.number().int().min(1).max(40),
  tarih_bilinmiyor: z.literal(true).optional(),
})).max(20);

const HashtagOnerisi = z.strictObject({
  etiket: PaketHashtag,
  neden: z.string().max(200),
  kaynak: z.enum(["konu", "guncel"]),
});

export const YayinVaryasyonlari = z.strictObject({
  basliklar: z.array(z.string().min(1).max(100)).min(3).max(5),
  aciklamalar: z.array(z.string().min(1).max(5000)).min(2).max(3),
  hashtag: z.array(HashtagOnerisi).max(15),
});

// Ajanın tek bir geçersiz etiketi diğer yayın önerilerini düşürmez.
export const YayinAjanCiktisi = YayinVaryasyonlari.extend({
  hashtag: z.array(HashtagOnerisi.extend({ etiket: z.string() })).max(15),
});

function yayinMetni(alan: string, azami: number, yenisatir: boolean) {
  return z.string().max(azami).refine((metin) => {
    try {
      metinKontrol(metin, alan, yenisatir, true);
      return yenisatir || metin.trim() !== "";
    } catch (h) {
      if (!(h instanceof Reddedildi)) throw h;
      return false;
    }
  });
}

export const YayinSecimGirdisi = z.strictObject({
  baslik: yayinMetni("baslik", 100, false),
  aciklama: yayinMetni("aciklama", 5000, true),
  hashtag: z.array(PaketHashtag).max(15),
  kapak: z.number().int().min(1).max(6),
}).partial();

export const KayitliHashtagler = z.array(z.unknown()).transform((etiketler) =>
  etiketler.filter((etiket): etiket is string => PaketHashtag.safeParse(etiket).success).slice(0, 15));

const KayitliSecim = z.object({
  baslik: z.string(),
  aciklama: z.string(),
  hashtag: KayitliHashtagler,
  kapak: z.number().int().min(1).max(6),
});

const YayinSecimKaydi = KayitliSecim.extend({ kapak_secildi: z.literal(false).optional() });

const PaketMetni = z.object({
  basliklar: z.array(z.string()).optional(),
  aciklama: z.string().optional(),
  sabit_yorum: z.string().optional(),
  hashtag: KayitliHashtagler.optional().catch(undefined),
  secim: KayitliSecim.optional().catch(undefined),
});

export type YayinSecimi = z.infer<typeof KayitliSecim>;
export type YayinSecimKaydi = z.infer<typeof YayinSecimKaydi>;
export type YayinVaryasyonlari = z.infer<typeof YayinVaryasyonlari>;

function yayinJsonOku(dizin: string | null, dosya: string): unknown {
  if (dizin === null) return null;
  try {
    return jsonOku(path.join(dizin, dosya), 64 * 1024);
  } catch {
    return null;
  }
}

export function yayinTaslagiOku(dizin: string | null) {
  return PaketMetni.safeParse(yayinJsonOku(dizin, "paket.json")).data;
}

export function yayinSecimiOku(dizin: string | null): YayinSecimKaydi | undefined {
  return YayinSecimKaydi.safeParse(yayinJsonOku(dizin, YAYIN_SECIM_DOSYASI)).data;
}

export function yayinVaryasyonlariOku(dizin: string | null): YayinVaryasyonlari | undefined {
  const kayit = YayinAjanCiktisi.safeParse(yayinJsonOku(dizin, YAYIN_VARYASYON_DOSYASI)).data;
  if (kayit === undefined) return undefined;
  return { ...kayit, hashtag: kayit.hashtag.filter(({ etiket }) => PaketHashtag.safeParse(etiket).success) };
}

export function seciliBasliklar(basliklar: string[], baslik: string): string[] {
  const sira = basliklar.indexOf(baslik);
  const kalan = sira === -1 ? basliklar : [...basliklar.slice(0, sira), ...basliklar.slice(sira + 1)];
  return [baslik, ...kalan.slice(0, 2)];
}
