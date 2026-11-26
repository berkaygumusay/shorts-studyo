import path from "node:path";
import { z } from "zod";
import { duzDosyaOku } from "./duz-dosya.js";
import { Reddedildi } from "./hatalar.js";

const AYAR_AZAMI = 1024 * 1024;
export const HexRenk = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const Kanal = z.number().int().min(0).max(255);
const Rgb = z.tuple([Kanal, Kanal, Kanal]);
const Renkler = z.record(z.string(), Rgb);
const Altyazi = z.object({ boyut: z.number().positive(), buyuk_harf: z.boolean(), agirlik: z.string(), etkin_renk: z.string() });
const StilAyari = z.object({
  stil: z.object({
    renkler: Renkler,
    altyazi: Altyazi,
    hazirlar: z.record(z.string(), z.object({
      ad: z.string(),
      aciklama: z.string(),
      varsayilan: z.boolean(),
      degisiklik: z.object({ renkler: Renkler.optional(), altyazi: Altyazi.partial().optional() }),
    })),
  }),
});

export function depoAyariOku(depo: string): unknown {
  const r = duzDosyaOku(path.join(depo, "ayar.json"), undefined, AYAR_AZAMI);
  if (r.tur !== "dosya" || r.kesik === true) return null;
  try {
    return JSON.parse(r.bytes.toString("utf8"));
  } catch {
    return null;
  }
}

export function stiller(depo: string) {
  const s = StilAyari.safeParse(depoAyariOku(depo));
  if (!s.success) return { ogeler: [] };
  const { renkler, altyazi, hazirlar } = s.data.stil;
  return {
    ogeler: Object.entries(hazirlar).map(([kimlik, { ad, aciklama, varsayilan, degisiklik }]) => ({
      kimlik, ad, aciklama, hazir: true as const, varsayilan,
      renkler: Object.fromEntries(Object.entries({ ...renkler, ...degisiklik.renkler }).map(([ad, rgb]) => [
        ad, "#" + rgb.map((n) => n.toString(16).padStart(2, "0")).join("").toUpperCase(),
      ])),
      altyazi: { ...altyazi, ...degisiklik.altyazi },
    })),
  };
}

export function stilKimliginiDogrula(depo: string, stil: string | null | undefined): void {
  if (stil != null && !stiller(depo).ogeler.some((o) => o.kimlik === stil)) throw new Reddedildi("bilinmeyen stil hazır ayarı");
}
