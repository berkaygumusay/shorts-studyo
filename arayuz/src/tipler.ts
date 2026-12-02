import { z } from "zod";

export const OyunSemasi = z.object({
  ad: z.string().min(1),
  kisa_ad: z.string().min(1).max(20),
  takma_adlar: z.array(z.string()),
  yayinci: z.string().nullable(),
});
export type Oyun = z.infer<typeof OyunSemasi>;

export const VideoSemasi = z.object({
  id: z.string(),
  url: z.string(),
  baslik: z.string(),
  kanal: z.string(),
  kanal_kimligi: z.string().nullable().default(null),
  sure: z.number().nullable().default(null),
});
export type Video = z.infer<typeof VideoSemasi>;

export const TaramaSatiriSemasi = z.object({
  id: z.string(),
  ornek_baslik: z.string(),
  videolar: z.array(VideoSemasi),
  makine_puani: z.number(),
  kara_liste_isareti: z.array(z.string()),
  oyun: OyunSemasi,
  tur: z.string(),
});
export type TaramaSatiri = z.infer<typeof TaramaSatiriSemasi>;

export const DogrulamaKaydiSemasi = TaramaSatiriSemasi.extend({
  durum: z.string(),
  ek_kaynak: z.array(z.string()),
  bagimsiz_kaynak: z.number(),
  video_kaynak: z.number(),
  tiklanabilir: z.boolean(),
}).passthrough();
export type DogrulamaKaydi = z.infer<typeof DogrulamaKaydiSemasi>;

export const AsamaSemasi = z.enum(["hazirlik", "metin_onayi", "uretim", "bitti"]);
export type Asama = z.infer<typeof AsamaSemasi>;

export const IsDurumuSemasi = z.enum([
  "sirada",
  "calisiyor",
  "bekliyor",
  "bitti",
  "hata",
  "goruntu_yetersiz",
  "durduruldu",
  "yarida",
]);
export type IsDurumu = z.infer<typeof IsDurumuSemasi>;

export const ADIMLAR = [
  "onay",
  "topla",
  "metin",
  "seslendir",
  "sik",
  "zaman",
  "muzik",
  "kurgu",
  "kur",
  "kontrol",
  "paket",
  "temizlik",
] as const;
export const AdimSemasi = z.enum(ADIMLAR);
export type Adim = z.infer<typeof AdimSemasi>;

export const AdimDurumuSemasi = z.enum(["bekliyor", "suruyor", "bitti", "hata"]);
export type AdimDurumu = z.infer<typeof AdimDurumuSemasi>;

export const AdimSuresiSemasi = z.object({
  adim: AdimSemasi,
  baslangic: z.string(),
  bitis: z.string().nullable(),
  sure_ms: z.number().int().min(0).nullable(),
  /** suruyor | bitti | hata | iptal | tekrar | yarida | taslaktan (ajansız kurulan kurgu; süre tahminine girmez) */
  sonuc: z.string(),
});
export type AdimSuresi = z.infer<typeof AdimSuresiSemasi>;
export const ADIM_SURELERI_AZAMI = 200;

export const MuzikDuzeySemasi = z.object({
  db: z.number().min(-30).max(-6).optional(),
  ofset: z.number().min(0).max(600).optional(),
});
export type MuzikDuzeyi = z.infer<typeof MuzikDuzeySemasi>;
export const MuzikSecimSemasi = MuzikDuzeySemasi.extend({ kimlik: z.string().nullable() });
export const SfxDuzeyi = z.number().min(-30).max(-6);
export const SfxSecimSemasi = z.strictObject({ kimlik: z.string().nullable(), db: SfxDuzeyi.optional() });
export const SFX_KIMLIK_DESENI = /^m-[a-z0-9]{10}$/;
const MuzikTabloSemasi = z.object({ taban: MuzikDuzeySemasi, bekleyen_sha: z.string().nullable() }).nullable().optional();
const KareUyarilariSemasi = z.array(z.object({ zaman: z.number(), neden: z.string() }));

export const IsKaydiSemasi = z.object({
  aday: z.string(),
  kardes: z.object({ grup: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/u), sira: z.literal([1, 2, 3]) }).optional(),
  oyun: OyunSemasi,
  tur: z.string(),
  baslik: z.string(),
  /** Tıklanan kartın video kimlikleri: onay ve indirme, motorun kaydındaki kümenin bununla aynı olduğunu doğrular. */
  kart_videolari: z.array(z.string()).optional(),
  kesif: z.string(),
  asama: AsamaSemasi,
  durum: IsDurumuSemasi,
  adimlar: z.record(AdimSemasi, AdimDurumuSemasi) as z.ZodType<Record<Adim, AdimDurumu>>,
  onayli_metin_sha: z.string().nullable(),
  cekimler_sha: z.string().nullable(),
  metin_uyarilari: z.array(z.object({ cumle: z.string(), neden: z.string() })),
  /** Uyarıların üretildiği (normalleşmiş) metnin sha-256'sı; eski kayıtta yok = null. */
  metin_uyarilari_sha: z.string().nullable().optional(),
  geri_donus_nedeni: z.string().nullable(),
  kare_uyarilari: KareUyarilariSemasi,
  oturum: z.string().nullable(),
  /** Kurgu ailesinin (kurgu, kurgu_duzelt) ayrı oturumu; eski kayıtta yok = null. */
  kurgu_oturum: z.string().nullable().optional(),
  kalip: z.object({ acilis: z.string(), ritim: z.string(), kart: z.string() }).nullable().optional(),
  stil: z.string().nullable().optional(),
  muzik_secim: MuzikSecimSemasi.optional(),
  sfx_secim: SfxSecimSemasi.optional(),
  /** Dondurulan karışımın tabanı ve yarıda kalırsa doğrulanacak bir sonraki tablo özeti. */
  muzik_tablo: MuzikTabloSemasi,
  gecen_surum: z.object({
    cekimler_sha: z.string(),
    muzik_tablo: MuzikTabloSemasi,
    neden: z.string(),
    kare_uyarilari: KareUyarilariSemasi.optional(),
  }).nullable().optional(),
  /** Son bakışın tek düzeltme hakkı ve yarıda kesilebilen geri yükleme. */
  bakis_turu: z.enum(["kullanildi", "geri_aliniyor"]).nullable().optional(),
  kontrol_turu: z.number(),
  /** Ön kapı (cekimleriKur) ret sayacı: kontrol turu bütçesini yemez; sınır 3, dolarsa `tukendi`. Taslak kabul edilince sıfırlanır. */
  on_kapi_turu: z.number().optional(),
  /** 3 tur doldu (kontrol ya da reddedilen taslak): surdur bunu insanın "yeniden dene" kararı sayar. */
  tukendi: z.boolean().optional(),
  /** Kurgu taslağının son reddedilme nedeni (kabul edilince temizlenir); sürdürmede kurgu_duzelt'e verilir. */
  son_red: z.string().nullable().optional(),
  /** Son bakışın bulduğu sorun (temizlenmiş neden): düzeltme turu çökerse sürdürmede kurgu_duzelt'e `bakis` olarak verilir; taslak kabul edilince temizlenir. */
  bakis: z.string().nullable().optional(),
  /** Kurgu ajanının taslağı (kurgu.json + paket.json) diske yazıldı ve henüz kabul edilmedi: sürdürmede ajan yeniden koşmaz, taslaktan kurulur. */
  taslak_hazir: z.boolean().optional(),
  hata: z.object({ adim: AdimSemasi.nullable(), ileti: z.string() }).nullable(),
  /** Adım süre kayıtları (en çok son 200); eski kayıtta yok. */
  adim_sureleri: z.array(AdimSuresiSemasi).optional(),
  olusturma: z.string(),
  guncelleme: z.string(),
  paket: z.string().nullable(),
  /** Ajan, kendi iş dizinindeki dosyaları kurcaladı (kapı ihlali): iş sürdürülemez, konu yeniden seçilir. */
  kurcalandi: z.boolean().optional(),
});
export type IsKaydi = z.infer<typeof IsKaydiSemasi>;

const KisaVideoMetni = z.string().max(300);
const OlayEkleri = z.discriminatedUnion("cesit", [
  z.object({
    cesit: z.literal("bulunan_video"),
    id: z.string().regex(/^[A-Za-z0-9_-]{11}$/u),
    baslik: KisaVideoMetni,
    kanal: KisaVideoMetni,
    url: KisaVideoMetni,
    kucuk_resim_url: z.string(),
  }).refine((v) => v.url === `https://www.youtube.com/watch?v=${v.id}`, { path: ["url"] })
    .refine((v) => v.kucuk_resim_url === `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, { path: ["kucuk_resim_url"] }),
  z.object({ cesit: z.literal("kesif_asamasi"), asama: z.string() }),
  z.object({ cesit: z.literal("son_kare"), medya_anahtari: z.literal("son-kare"), uretim_zamani: z.iso.datetime({ offset: true }) }),
  z.object({
    cesit: z.literal("ses_zarfi"),
    ornek_araligi_ms: z.number().int().positive(),
    tepe_degerleri: z.array(z.number().min(0).max(1)).max(600),
  }),
]);
export type BilinenOlayEki = z.infer<typeof OlayEkleri>;
const BILINEN_EKLER = new Set<string>(OlayEkleri.options.map((s) => s.shape.cesit.value));
const OlayEkiSemasi = z.union([
  OlayEkleri,
  z.looseObject({ cesit: z.string().refine((cesit) => !BILINEN_EKLER.has(cesit)) }),
]);

export const OlaySemasi = z.object({
  sira: z.number().int(),
  zaman: z.string(),
  tur: z.enum(["adim", "ajan", "motor", "durum", "kapi", "hata"]),
  adim: AdimSemasi.optional(),
  ileti: z.string(),
  /** Adım bitti/hata olaylarında: adımın süresi (ms). */
  sure_ms: z.number().int().min(0).optional(),
  ilerleme: z.object({
    yuzde: z.number().min(0).max(100).nullable(),
    kalan_sure_tahmini_ms: z.number().nonnegative().nullable(),
  }).optional(),
  ek: OlayEkiSemasi.optional(),
});
export type Olay = z.infer<typeof OlaySemasi>;

export const KonuSemasi = z.object({
  aday: z.string(),
  baslik: z.string(),
  aciklama: z.string(),
  videolar: z.array(VideoSemasi),
  ek_kaynaklar: z.array(z.string()),
  video_kaynak: z.number(),
  tiklanabilir: z.boolean(),
  neden_tiklanamaz: z.string().nullable(),
  surprizbozan: z.boolean(),
  onerilen: z.boolean(),
});
export type Konu = z.infer<typeof KonuSemasi>;

export const KesifSemasi = z.object({
  kimlik: z.string(),
  girdi: z.string(),
  durum: z.enum(["calisiyor", "oyun_bekliyor", "tur_bekliyor", "taraniyor", "konu_bekliyor", "hata"]),
  oyun: OyunSemasi.nullable(),
  belirsiz: z.array(z.object({ ad: z.string(), aciklama: z.string() })),
  turler: z.array(z.object({ anahtar: z.string(), ad: z.string(), aciklama: z.string(), kilitli: z.boolean() })),
  secilen_tur: z.string().nullable(),
  konular: z.array(KonuSemasi),
  reddedilen: z.array(z.object({ baslik: z.string(), neden: z.string() })),
  oturum: z.string().nullable(),
  hata: z.string().nullable(),
  kesif_asamasi: z.string().nullable().default(null),
  tarama_baslangici: z.iso.datetime({ offset: true }).nullable().default(null),
  hata_asamasi: z.string().nullable().default(null),
  kalan_sure_tahmini_ms: z.number().nonnegative().nullable().default(null),
  olusturma: z.string(),
});
export type Kesif = z.infer<typeof KesifSemasi>;

/** Paket metni (isler/<ad>/paket.json'dan salt okunur). */
export type Yayin = { basliklar: string[]; aciklama: string; sabit_yorum: string };
/** `GET /api/is/:ad` ekleri: salt okuma, her alan ≤ 64 KB. */
export type IsEkleri = { kontrol_raporu: string | null; ekran_yazilari: string[]; yayin: Yayin | null };

/** `GET /api/paketler` satırı: uygulamanın işi olmayan bir `inceleme/<tarih>-<ad>/` paketi. */
export type PaketOzeti = { kimlik: string; ad: string; tarih: string };
/** `GET /api/paket/:kimlik`: salt okuma; eksik bölüm `null` (uydurma yok); metinler güvenilmez ajan metnidir. */
export type PaketAyrintisi = PaketOzeti & {
  dizin: string;
  yayin: Yayin | null;
  kontrol_raporu: string | null;
  medya: { video: true; paylas: boolean; kareler: boolean; kanca: boolean };
};
