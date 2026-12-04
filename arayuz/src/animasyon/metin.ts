import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { z } from "zod";
import { bolumAltDizini, bolumBaytlari } from "./araclar.js";
import { Okunus } from "./semalar.js";

export const ANLATIM = "script/narration.json";
export const SAY = "script/say.json";

export function bolumMetniOku<T>(ep: string, sema: z.ZodType<T>, metinYazildi = true) {
  const bos = { narration: null, okunus: null, sha: null, sha_girdileri: [], okunusHatasi: false };
  if (!metinYazildi) return bos;
  const ham = bolumBaytlari(ep, ANLATIM);
  if (ham === null) return bos;
  let narration: T;
  try {
    narration = sema.parse(JSON.parse(ham.toString("utf8")));
  } catch {
    return bos;
  }

  const hataliOkunus = { ...bos, narration, okunusHatasi: true };
  try {
    const say = bolumBaytlari(ep, SAY);
    if (say === null && (!bolumAltDizini(ep, "script") ||
      fs.lstatSync(path.join(ep, SAY), { throwIfNoEntry: false }) !== undefined)) return hataliOkunus;

    let okunus: z.infer<typeof Okunus> | null = null;
    if (say !== null) {
      const veri = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(say));
      okunus = Okunus.parse(veri);
      // Ayrıştırıcının atladığı bir anahtar (ör. __proto__) özette kalmamalı.
      if (Object.keys(veri).length !== Object.keys(okunus).length) return hataliOkunus;
    }
    const sha = createHash("sha256").update(ham).update("\0").update(say ?? "").digest("hex");
    const sha_girdileri = say === null ? [ANLATIM] : [ANLATIM, SAY];
    return { narration, okunus, sha, sha_girdileri, okunusHatasi: false };
  } catch {
    return hataliOkunus;
  }
}
