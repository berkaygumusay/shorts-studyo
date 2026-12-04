import { z } from "zod";
import paFontlari from "../../../animasyon/sablon-pa/fonts/izinli.json" with { type: "json" };
import { Anlatim, StilOnerisi, StilSecimi } from "./semalar.js";

// Satır sonu, denetim, biçim (bidi, sıfır genişlik) karakteri ve kenar boşluğu reddedilir:
// onay ekranında okunan metin ekranda ve seste aynı görünmeli.
export const GorunenMetin = z.string().max(2000)
  .refine((s) => s.trim().length > 0 && s === s.trim(), "metin boş olamaz veya boşlukla başlayıp bitemez")
  .refine((s) => !/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(s), "metin denetim veya biçim karakteri içeremez");
const Satir = Anlatim.shape.lines.element.extend({ text: GorunenMetin, say: GorunenMetin.optional(), image: GorunenMetin.optional() });
const Kimlik = Satir.shape.id;
const benzersiz = (ogeler: { id: string }[]) => new Set(ogeler.map(({ id }) => id)).size === ogeler.length;

const KaynakAdresi = z.string().max(2048).refine((s) => {
  const url = URL.parse(s);
  if (url === null || !/^https?:\/\//iu.test(s) || url.username || url.password) return false;
  // IP adresi ve tek etiketli ad (localhost) bağımsız kaynak sayısını şişirmesin diye kabul edilmez.
  const ad = url.hostname.replace(/\.+$/u, "");
  return /^(?:[a-z0-9-]+\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)$/u.test(ad);
}, "kaynak adresi alan adlı geçerli bir HTTP(S) adresi olmalı");

export const PaOlgular = z.array(z.strictObject({
  id: Kimlik, claim: z.string().trim().min(1).max(2000),
  number: z.union([z.number(), z.string().trim().min(1).max(300)]).optional(),
  sources: z.array(KaynakAdresi).max(12),
  kind: z.enum(["song_content", "history", "interpretation"]),
  note: z.string().trim().max(2000),
})).max(80).refine(benzersiz)
  .refine((olgular) => Buffer.byteLength(JSON.stringify(olgular), "utf8") < 1024 * 1024, "olgu dosyası çok büyük");
export type PaOlgular = z.infer<typeof PaOlgular>;

export const PA_YAZI_TIPLERI = Object.keys(paFontlari) as (keyof typeof paFontlari)[];
const YaziTipi = z.enum(PA_YAZI_TIPLERI);
export const PaStilOnerileri = z.strictObject({
  oneriler: z.array(StilOnerisi.omit({ ornek_kare_t: true }).extend({ yazi_tipi: YaziTipi }))
    .length(3).refine(benzersiz),
});
export const PaStilSecimi = StilSecimi.extend({ yazi_tipi: YaziTipi });

const Bolum = z.enum(["baslik", "tarihce", "anlam", "kapanis"]);
const EkranOlcusu = z.union([z.literal(3), z.literal(4)]);
const Ekran = z.strictObject({
  bolum: Bolum, olcu_sayisi: EkranOlcusu, cumleler: z.array(Satir).min(1).max(2),
});
export const PaMetin = z.strictObject({
  baslik: Anlatim.shape.baslik,
  ekranlar: z.array(Ekran).min(5).max(6),
}).superRefine(({ ekranlar }, ctx) => {
  const hata = (message: string) => ctx.addIssue({ code: "custom", path: ["ekranlar"], message });
  if (!/^baslik tarihce (anlam ){2,3}kapanis$/u.test(ekranlar.map(({ bolum }) => bolum).join(" "))) {
    hata("başlık, tarihçe, anlam ve kapanış sırası geçersiz");
  }
  if (ekranlar.some(({ bolum, cumleler }) => cumleler.length !== (bolum === "kapanis" ? 1 : 2))) {
    hata("kapanış tek, diğer ekranlar iki cümle olmalı");
  }
  if (!benzersiz(ekranlar.flatMap(({ cumleler }) => cumleler))) hata("cümle kimlikleri benzersiz olmalı");
  // Okuma bütçesi metni reddetmez. Kullanıcı sığmayan cümleleri bölüm yanıtında görebilir.
});
export type PaMetin = z.infer<typeof PaMetin>;

const KesirliVurus = z.number().min(1).max(4.5).multipleOf(0.5);
export const PaAnlatim = z.strictObject({
  template: z.literal("pa-studyo-1"),
  baslik: PaMetin.shape.baslik,
  ekranlar: z.array(Ekran.omit({ cumleler: true })).min(5).max(6),
  lines: z.array(Satir.extend({
    card: z.int().min(1).max(6), part: Bolum, bar: z.int().positive().nullable(),
    beat: KesirliVurus.nullable(), slot: z.literal("s1"), role: z.enum(["cumle1", "cumle2", "kapanis"]),
  })).min(9).max(11).refine(benzersiz),
});
export type PaAnlatim = z.infer<typeof PaAnlatim>;

const Dogrulama = z.strictObject({
  id: Kimlik,
  // Önerinin baytları uygulama anına kadar aynen saklanır.
  oneri: GorunenMetin.optional(),
});
const oneriUyumlu = ({ durum, oneri }: { durum: string; oneri?: string }) =>
  (durum === "oneri") === (oneri !== undefined);
export const PaDogrulama = z.strictObject({
  olgular: z.array(Dogrulama.extend({ durum: z.enum(["gecti", "oneri", "ret", "bekliyor"]) })
    .refine(oneriUyumlu)).max(80).refine(benzersiz),
  cumleler: z.array(Dogrulama.extend({ durum: z.enum(["gecti", "oneri", "ret"]) })
    .refine(oneriUyumlu)).max(11).refine(benzersiz),
});
export type PaDogrulama = z.infer<typeof PaDogrulama>;
export const PaOneriGirdisi = z.strictObject({ oneri_sha256: z.string() });

const PaHashtag = GorunenMetin.regex(/^#[\p{L}\p{N}]+$/u);
export const PaYayin = z.strictObject({
  biliyor: z.array(Kimlik).max(6).refine((ids) => new Set(ids).size === ids.length),
  hashtagler: z.array(PaHashtag).min(3).max(8)
    .refine((etiketler) => new Set(etiketler.map((etiket) => etiket.toLowerCase())).size === etiketler.length),
  alt_metin: GorunenMetin,
});
