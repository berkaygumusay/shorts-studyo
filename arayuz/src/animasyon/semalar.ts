import { z } from "zod";
import { webAdresiIzinli } from "../ajan-izinleri.js";
import { adGecerli } from "../yollar.js";

const Kimlik = z.string().refine(adGecerli);
const KisaMetin = z.string().trim().min(1).max(300);
const Tarih = z.iso.date().nullable();
const SiraNumarasi = z.number().int().positive();

export const OnerGirdisi = z.strictObject({ sinif: Kimlik });
export const SeriGirdisi = z.strictObject({
  sinif: Kimlik,
  etkinlik: KisaMetin,
  kapsam: z.record(KisaMetin, z.string().trim().min(1).max(2000)),
});
export const SeriOnayi = z.strictObject({ onay: Kimlik, cikarilan: z.array(SiraNumarasi).optional() });

const Kaynak = z.strictObject({ url: z.string().max(2048).refine(webAdresiIzinli) });
const Oneri = z.strictObject({
  etkinlik: KisaMetin,
  tarih: Tarih,
  tarih_kesin: z.boolean(),
  kaynaklar: z.array(Kaynak).max(8),
  neden: z.string().trim().min(1).max(1000),
});
export const OnerCiktisi = z.strictObject({ oneriler: z.array(Oneri).max(20) });
export const SeriSorulari = z.strictObject({ sorular: z.array(KisaMetin).min(1).max(2) });
export const SeriPlani = z.strictObject({
  bolumler: z.array(z.strictObject({
    sira: SiraNumarasi,
    karakter: KisaMetin,
    onerilen_yayin_tarihi: Tarih,
    dogrulanamayan: z.array(KisaMetin).max(20),
  })).min(1).max(40).refine((bolumler) => new Set(bolumler.map(({ sira }) => sira)).size === bolumler.length),
});

export const OnerKaydi = OnerCiktisi.extend({
  sinif: Kimlik,
  durum: z.enum(["sirada", "calisiyor", "hazir", "hata"]),
});
export const SeriKaydi = SeriGirdisi.extend({
  seri: Kimlik,
  durum: z.enum(["sirada", "calisiyor", "soru_bekliyor", "hazir", "onaylandi", "hata"]),
  sorular: z.array(KisaMetin),
  plan: SeriPlani.nullable(),
  bolumler: z.array(z.strictObject({ sira: SiraNumarasi, bolum: Kimlik })),
  baslatildi_ms: z.number(),
});
