import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { Reddedildi } from "../hatalar.js";
import { bolumBaytlari, bolumDosyasiYaz, bolumJsonOku, bolumJsonYaz } from "./araclar.js";

export const PA_SABLON = "animasyon/sablon-pa";
const AltYol = z.string().regex(/^[a-zA-Z0-9_./-]+$/u)
  .refine((yol) => !yol.split("/").some((parca) => parca === "" || parca === "." || parca === ".."));
const ShaListesi = z.record(AltYol, z.strictObject({
  source: AltYol, sha256: z.string().regex(/^[a-f0-9]{64}$/u), overlay: z.literal(true).optional(),
}));

export function paDosyasi(kok: string, alt: string, azami = 8 * 1024 * 1024): Buffer {
  const baytlar = bolumBaytlari(kok, alt, azami);
  if (!baytlar?.length) throw new Reddedildi(`PA dosyası okunamadı: ${alt}`);
  return baytlar;
}

export function paSablonKur(depo: string, ep: string, profil: string, varOlaniKoru = false) {
  const liste = ShaListesi.parse(bolumJsonOku(depo, `${PA_SABLON}/sha256.json`));
  for (const [alt, { source, sha256 }] of Object.entries(liste)) {
    const dosya = paDosyasi(depo, source);
    if (createHash("sha256").update(dosya).digest("hex") !== sha256) {
      throw new Reddedildi(`PA şablon SHA-256 uyuşmuyor: ${alt}`);
    }
    if (!varOlaniKoru || fs.lstatSync(path.join(ep, alt), { throwIfNoEntry: false }) === undefined) {
      bolumDosyasiYaz(ep, alt, dosya);
    }
  }
  const profilYolu = AltYol.parse(profil);
  const profilVerisi: unknown = JSON.parse(paDosyasi(depo, profilYolu).toString("utf8"));
  bolumJsonYaz(ep, "script/kanal.json", { profil: profilVerisi });
}

export const paSablonYolu = (depo: string) => path.join(depo, PA_SABLON);
