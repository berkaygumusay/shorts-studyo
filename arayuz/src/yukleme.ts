import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import type { IsKaydi } from "./tipler.js";
import type { Kokler } from "./yollar.js";

const AZAMI_BAYT = 5 * 1024 * 1024;
const YuklemeSemasi = z.object({
  paket: z.string().regex(/^(?:\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]{0,63}|bolum:[a-z0-9][a-z0-9-]{0,63}:[a-z0-9][a-z0-9-]{0,63})$/),
  video_id: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  url: z.string(),
  gorunurluk: z.literal("gizli"),
  kanal: z.string().regex(/^@[A-Za-z0-9._-]{1,100}$/),
  zaman: z.iso.datetime({ offset: true }),
}).refine(({ url, video_id }) => url === `https://youtu.be/${video_id}`);

export type Yukleme = Omit<z.infer<typeof YuklemeSemasi>, "paket">;

const YuklemeAyari = z.object({ kayit: z.unknown().optional(), kaynaklari_temizle: z.unknown().optional() });

function yuklemeAyariOku(k: Kokler): z.infer<typeof YuklemeAyari> | undefined {
  try {
    const ham = JSON.parse(fs.readFileSync(path.join(k.depo, "ayar.json"), "utf8"));
    const sonuc = YuklemeAyari.safeParse(ham?.yukleme);
    return sonuc.success ? sonuc.data : undefined;
  } catch {
    return undefined;
  }
}

export function yuklemeKaydiYolu(k: Kokler, env: NodeJS.ProcessEnv = process.env): string | null {
  const ortamYolu = env.MOTOR_YUKLEME_KAYDI;
  if (!ortamYolu && (env.ARAYUZ_TEST === "1" || process.env.ARAYUZ_TEST === "1")) return null;
  const yol = ortamYolu || yuklemeAyariOku(k)?.kayit;
  if (typeof yol !== "string" || yol === "") return null;
  const ev = env.HOME || os.homedir();
  return path.resolve(k.depo, yol === "~" ? ev : yol.startsWith("~/") ? path.join(ev, yol.slice(2)) : yol);
}

export function yuklemeTemizligiAcik(k: Kokler): boolean {
  return yuklemeAyariOku(k)?.kaynaklari_temizle !== false;
}

export function yuklemeleriOku(yol: string | null): Map<string, Yukleme> {
  const kayitlar = new Map<string, Yukleme>();
  if (yol === null) return kayitlar;
  let satirlar: string[];
  try {
    const fd = fs.openSync(yol, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    try {
      const bilgi = fs.fstatSync(fd);
      if (!bilgi.isFile()) return kayitlar;
      const bellek = Buffer.alloc(Math.min(bilgi.size, AZAMI_BAYT));
      const baslangic = bilgi.size - bellek.length;
      let okunan = 0;
      while (okunan < bellek.length) {
        const adet = fs.readSync(fd, bellek, okunan, bellek.length - okunan, baslangic + okunan);
        if (adet === 0) break;
        okunan += adet;
      }
      satirlar = bellek.toString("utf8", 0, okunan).split("\n");
      if (baslangic !== 0) satirlar.shift();
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return kayitlar;
  }
  for (const satir of satirlar) {
    if (!satir.trim()) continue;
    try {
      const sonuc = YuklemeSemasi.safeParse(JSON.parse(satir));
      if (sonuc.success) {
        const { paket, ...yukleme } = sonuc.data;
        kayitlar.set(paket, yukleme);
      }
    } catch {
      continue;
    }
  }
  return kayitlar;
}

export function paketYuklemesi(kayitlar: ReadonlyMap<string, Yukleme>, paket: string | null | undefined): Yukleme | null {
  return paket ? kayitlar.get(path.basename(paket)) ?? null : null;
}

export function isYuklemesi(kayitlar: ReadonlyMap<string, Yukleme>, is: Pick<IsKaydi, "paket" | "olusturma"> | null): Yukleme | null {
  if (is === null) return null;
  return hedefYuklemesi(kayitlar, is.paket ? path.basename(is.paket) : null, is.olusturma);
}

export function hedefYuklemesi(kayitlar: ReadonlyMap<string, Yukleme>, paket: string | null, olusturma: string): Yukleme | null {
  const yukleme = paket === null ? undefined : kayitlar.get(paket);
  return yukleme !== undefined && Date.parse(yukleme.zaman) >= Date.parse(olusturma) ? yukleme : null;
}
