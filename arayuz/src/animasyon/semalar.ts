import { z } from "zod";
import { webAdresiAyristir } from "../ajan-izinleri.js";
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

const Kaynak = z.strictObject({
  url: z.string().max(2048).refine((url) => webAdresiAyristir(url) !== null, "kaynak adresi geçerli bir HTTPS adresi olmalı"),
});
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

export const ONER_HATASI_AZAMI = 300;
export const OnerKaydi = OnerCiktisi.extend({
  sinif: Kimlik,
  durum: z.enum(["sirada", "calisiyor", "hazir", "hata"]),
  hata: z.string().min(1).max(ONER_HATASI_AZAMI).optional(),
  baslatildi_ms: z.number().int().nonnegative().optional(), // 4 Ara öncesi kayıtlarda yok
});
export const SeriKaydi = SeriGirdisi.extend({
  seri: Kimlik,
  durum: z.enum(["sirada", "calisiyor", "soru_bekliyor", "hazir", "onaylandi", "hata"]),
  sorular: z.array(KisaMetin),
  plan: SeriPlani.nullable(),
  bolumler: z.array(z.strictObject({ sira: SiraNumarasi, bolum: Kimlik })),
  baslatildi_ms: z.number(),
});

const SatirKimligi = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/);
const StilKimligi = z.string().regex(/^[a-z0-9][a-z0-9-]{1,29}$/).refine((id) => id !== "karsilastirma");
const LemoStili = z.string().regex(/^[a-z0-9_-]+$/).max(64);
const Renk = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const Palet = z.strictObject({ zemin: Renk, murekkep: Renk, vurgu: Renk });
export const StilOnerisi = z.strictObject({
  id: StilKimligi, ad: KisaMetin, lemo_stil: LemoStili, gerekce: z.string().trim().min(1).max(1000),
  palet: Palet, ornek_kare_t: z.number().nonnegative(),
});
const benzersiz = (kayitlar: { id: string }[]) => new Set(kayitlar.map(({ id }) => id)).size === kayitlar.length;

export const Olgular = z.array(z.strictObject({
  id: SatirKimligi, claim: z.string().trim().min(1).max(2000), sources: z.array(Kaynak).max(12),
  number: z.union([z.number(), KisaMetin]).optional(), note: z.string().trim().max(2000).optional(),
  status: z.enum(["unknown", "verified"]).optional(),
})).max(80).refine(benzersiz, "olgu kimlikleri benzersiz olmalı");
export const ArastirmaCiktisi = z.strictObject({ facts: Olgular });
export const StilOnerileri = z.strictObject({
  oneriler: z.array(StilOnerisi).length(3).refine(benzersiz, "stil kimlikleri benzersiz olmalı"),
});
export const StilSecimi = StilOnerisi.pick({ id: true, ad: true, lemo_stil: true, palet: true }).extend({
  secen: z.literal("kullanici"), tarih: z.iso.datetime({ offset: true }),
});
export const StilGirdisi = z.strictObject({ id: StilKimligi });
export const MetinDuzeltmeGirdisi = z.strictObject({ not: z.string().max(500).trim().min(1) });
export const MetinOnayGirdisi = z.strictObject({ metin_sha256: z.string(), ucretli_onay: z.boolean().optional() });
export const MuzikGirdisi = z.strictObject({ kimlik: Kimlik, tekrar_izin: z.boolean().optional() });
export const Anlatim = z.strictObject({
  baslik: KisaMetin,
  lines: z.array(z.strictObject({
    id: SatirKimligi, text: z.string().trim().min(1).max(2000), say: z.string().trim().min(1).max(2000).optional(),
    facts: z.array(SatirKimligi).max(20),
  })).min(1).max(60).refine(benzersiz, "satır kimlikleri benzersiz olmalı"),
});

const OkunusMetni = z.string().refine((metin) => metin.trim().length > 0);
export const Okunus = z.record(SatirKimligi, z.union([
  OkunusMetni,
  z.strictObject({ say: OkunusMetni.optional(), speed: z.number().optional(), emotion: OkunusMetni.optional() }),
]));
