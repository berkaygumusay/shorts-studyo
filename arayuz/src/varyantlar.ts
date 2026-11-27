import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { Reddedildi } from "./hatalar.js";
import { jsonOku, jsonYaz, yanKosuDizininiDenetle } from "./yan-kosu.js";
import { gercekYol, isYolu, type Kokler } from "./yollar.js";

export const YanKosuDurumu = z.enum(["sirada", "calisiyor", "bitti", "hata"]);
export const CekimYenidenSonuc = z.strictObject({
  durum: YanKosuDurumu,
  sira: z.number().int().nonnegative(),
  hata: z.string().nullable(),
});
export type CekimYenidenDurumu = (z.infer<typeof CekimYenidenSonuc> | { durum: "yok"; sira: null; hata: null }) & {
  eskiyecek_varyant: number;
};

export const VaryantKimligi = z.enum(["v-1", "v-2", "v-3"]);
export type VaryantKimligi = z.infer<typeof VaryantKimligi>;
const VaryantKaydi = z.strictObject({
  kimlik: VaryantKimligi,
  kanca: z.string().min(1).max(400),
  durum: YanKosuDurumu.or(z.literal("eski")),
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
export const VARYANT_DOSYASI = "ara/varyantlar.json";
export const VARYANT_AD_SONEKI = /-v-[1-3]$/u;
const HAM_SES_DOSYALARI = new Set(["ham.mp3", "ham.json", "ham.kelimeler.json", "ham.eksik.mp3", "ham.uretiliyor"]);

export const varyantMetni = (kanca: string, govde: string): string => `${kanca.trim()} ${govde}`;

export function varyantIsAdi(ad: string, kimlik: VaryantKimligi): string {
  if (ad.length + kimlik.length + 1 <= 64) return `${ad}-${kimlik}`;
  const sha = createHash("sha256").update(ad).digest("hex").slice(0, 12);
  return `${ad.slice(0, 47)}-${sha}-${kimlik}`;
}

export function varyantDosyasiniOku(dizin: string): VaryantKaydi[] {
  yanKosuDizininiDenetle(path.join(dizin, "ara"));
  const ham = jsonOku(path.join(dizin, VARYANT_DOSYASI), 16 * 1024);
  if (ham === undefined) return [];
  const sonuc = VaryantDosyasi.safeParse(ham);
  if (!sonuc.success) throw new Reddedildi("varyant kayıtları okunamadı");
  return sonuc.data.ogeler;
}

export function varyantlariEskit(dizin: string): void {
  const ogeler = varyantDosyasiniOku(dizin);
  if (ogeler.some((oge) => oge.durum === "bitti")) {
    jsonYaz(path.join(dizin, VARYANT_DOSYASI), { ogeler: ogeler.map((oge) => oge.durum === "bitti"
      ? { ...oge, durum: "eski", hata: "ana video değişti", medya: null }
      : oge) });
  }
}

export function eskiVaryantCiktilariniSil(k: Kokler, ad: string, dizin: string): void {
  try {
    for (const oge of varyantDosyasiniOku(dizin)) {
      if (oge.durum === "eski") varyantArtiklariniSil(k, varyantIsAdi(ad, oge.kimlik));
    }
  } catch {
    console.warn(`eski varyant çıktıları temizlenemedi (${ad})`);
  }
}

export function varyantArtiklariniSil(k: Kokler, ad: string, anlatimiTemizle = false): void {
  const dizin = isYolu(k, ad);
  if (!fs.lstatSync(dizin, { throwIfNoEntry: false })?.isDirectory() ||
      gercekYol(dizin) !== path.join(gercekYol(k.isler), ad) ||
      fs.lstatSync(path.join(dizin, "is.json"), { throwIfNoEntry: false })) return;
  for (const alt of ["ara", "cikti"]) fs.rmSync(path.join(dizin, alt), { recursive: true, force: true });
  if (!anlatimiTemizle) return;
  const ses = path.join(dizin, "ses");
  const anlatim = path.join(ses, "anlatim");
  yanKosuDizininiDenetle(ses);
  if (!fs.lstatSync(anlatim, { throwIfNoEntry: false })?.isDirectory()) return;
  for (const ad of fs.readdirSync(anlatim)) {
    // Cartesia'nın yarım kalmış ücretli yazımları da ham sesin parçası.
    if (HAM_SES_DOSYALARI.has(ad) || HAM_SES_DOSYALARI.has(ad.replace(/\.tmp$/u, "")) || /^ham\.eksik\.mp3\..+\.tmp$/u.test(ad)) continue;
    fs.rmSync(path.join(anlatim, ad), { recursive: true, force: true });
  }
}
