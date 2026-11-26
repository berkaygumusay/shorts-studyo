import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { guvenliIsDizini } from "./cekimler-oku.js";
import { duzDosyaOku } from "./duz-dosya.js";
import { Bulunamadi, GecersizGirdi, MotorHatasi, Reddedildi } from "./hatalar.js";
import type { Motor } from "./motor.js";
import { medyaYaniti } from "./medya.js";
import { MuzikSecimSemasi } from "./tipler.js";
import { gercekYol, icinde, type Kokler } from "./yollar.js";

const Kimlik = z.string().regex(/^m-[a-z0-9]{10}$/);
const Tur = z.enum(["muzik", "sfx"]);
const Lisans = z.object({ tur: z.string(), kaynak: z.string(), not: z.string() });
const MuzikListesi = z.object({
  gelen_dizin: z.string(),
  ogeler: z.array(z.object({
    kimlik: Kimlik,
    ad: z.string(),
    sanatci: z.string(),
    tur: Tur,
    sure_sn: z.number().nonnegative(),
    lisans: Lisans,
    bpm: z.number().positive().nullable(),
    kullanim: z.number().int().nonnegative(),
    eklendi: z.string(),
  })),
  gelen: z.array(z.object({ dosya: z.string(), boyut: z.number().int().nonnegative() })),
});
export type MuzikListesi = z.infer<typeof MuzikListesi>;

const ArgMetni = z.string().regex(/^[^\0]*$/);
export const MuzikAlGirdisi = z.strictObject({
  dosya: z.string().regex(/^(?!\.)[^/\\\0]{1,200}$/),
  ad: ArgMetni.min(1).max(80),
  sanatci: ArgMetni.min(1).max(80),
  lisans: z.strictObject({ tur: ArgMetni.max(80), kaynak: ArgMetni.max(300), not: ArgMetni.max(500) }),
  tur: Tur.optional(),
});
export type MuzikAlGirdisi = z.infer<typeof MuzikAlGirdisi>;

export const IsMuzikGirdisi = z.strictObject({ ...MuzikSecimSemasi.omit({ kimlik: true }).shape, muzik: z.string().nullable() });

export function muzikKimligi(kimlik: string): string {
  if (!Kimlik.safeParse(kimlik).success) throw new GecersizGirdi("geçersiz müzik kimliği");
  return kimlik;
}

export function muzikListesiCoz(out: string): MuzikListesi {
  try {
    return MuzikListesi.parse(JSON.parse(out));
  } catch {
    throw new MotorHatasi("muzik", 0, [], "müzik kitaplığı çıktısı geçersiz");
  }
}

/** bin/muzik.py ile aynı kök. Göreli ortam yolları motorun çalışma dizinine göredir. */
export function muzikKoku(depo: string, env: Record<string, string | undefined>): string {
  const ev = env.HOME ?? os.homedir();
  const genislet = (yol: string): string => yol === "~" || yol.startsWith("~/") ? path.join(ev, yol.slice(2)) : yol;
  const taban = process.platform === "darwin" ? path.join(ev, "Library", "Application Support") : genislet(env.XDG_DATA_HOME || "~/.local/share");
  return path.resolve(depo, env.MOTOR_MUZIK ? genislet(env.MOTOR_MUZIK) : path.join(taban, "shorts-studyo", "muzik"));
}

/** CLI ilk listede dizinleri ve kilidi oluşturur. Korunan köklerde bunu ajanlar başlamadan yap. */
export function muzikKokunuHazirla(kok: string, korunanlar: string[]): void {
  const gercek = gercekYol(kok);
  if (!korunanlar.some((yol) => icinde(gercek, gercekYol(yol)))) return;
  fs.mkdirSync(path.join(gercek, "gelen"), { recursive: true });
  fs.mkdirSync(path.join(gercek, "parcalar"), { recursive: true });
  const secenekler = fs.constants.O_RDONLY | fs.constants.O_CREAT | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK;
  fs.closeSync(fs.openSync(path.join(gercek, ".kilit"), secenekler));
}

export async function muzikMedyaYaniti(motor: Pick<Motor, "muzikListe" | "muzikKoku">, kimlik: string, range: string | undefined): Promise<Response> {
  const { ogeler } = await motor.muzikListe();
  if (!ogeler.some((o) => o.kimlik === kimlik)) throw new Bulunamadi("medya bulunamadı");
  let dizin: string;
  try {
    dizin = path.join(gercekYol(motor.muzikKoku()), "parcalar");
    if (!fs.lstatSync(dizin).isDirectory() || gercekYol(dizin) !== dizin) throw new Reddedildi("medya reddedildi");
  } catch (h) {
    if ((h as NodeJS.ErrnoException).code === "ENOENT") throw new Bulunamadi("medya bulunamadı");
    throw new Reddedildi("medya reddedildi");
  }
  return medyaYaniti(path.join(dizin, `${kimlik}.wav`), "audio/wav", range);
}

const IsMuzikBilgisi = z.object({ kimlik: z.string().nullable().optional(), ad: z.string().nullable().optional(), gecici: z.boolean() });

function muzikIsaretiOku(k: Kokler, ad: string): Buffer | null {
  try {
    const dizin = guvenliIsDizini(k, ad);
    if (dizin === null || gercekYol(dizin) !== path.join(gercekYol(k.isler), ad)) return null;
    const ses = path.join(dizin, "ses");
    if (gercekYol(ses) !== path.join(gercekYol(dizin), "ses")) return null;
    const r = duzDosyaOku(path.join(ses, "muzik.json"), undefined, 64 * 1024);
    return r.tur === "dosya" && r.kesik !== true ? r.bytes : null;
  } catch {
    return null;
  }
}

export function muzikIsaretiSha(k: Kokler, ad: string): string | null {
  const isaret = muzikIsaretiOku(k, ad);
  return isaret === null ? null : createHash("sha256").update(isaret).digest("hex");
}

export function muzikBilgisiOku(k: Kokler, ad: string) {
  const isaret = muzikIsaretiOku(k, ad);
  if (isaret === null) return null;
  try {
    const { kimlik, ad: parcaAdi, gecici } = IsMuzikBilgisi.parse(JSON.parse(isaret.toString("utf8")));
    return { kimlik: kimlik ?? null, ad: parcaAdi ?? null, gecici };
  } catch {
    return null;
  }
}
