import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { Bulunamadi } from "./hatalar.js";
import { medyaYaniti } from "./medya.js";
import { depoAyariOku } from "./stiller.js";
import type { Oyun } from "./tipler.js";
import { jsonYaz, metinYaz } from "./yan-kosu.js";
import { adGecerli, gercekYol } from "./yollar.js";

const AZAMI_BAYT = 5 * 1024 * 1024;
const ZAMAN_ASIMI_MS = 15_000;
const TEKRAR_MS = 60 * 60 * 1000;
const YONLENDIRMELER = new Set([301, 302, 303, 307, 308]);
const GIRIS_BICIMLERI = new Map([["image/jpeg", "jpeg_pipe"], ["image/png", "png_pipe"], ["image/webp", "webp_pipe,webp_anim"]]);

const ResimKaynagi = z.object({
  kucuk_resim_url: z.string(),
  kaynak_sayfa: z.url({ protocol: /^https$/ }),
  lisans_notu: z.string(),
});
const OyunAyari = z.object({ oyunlar: z.record(z.string(), z.unknown()) });
type ResimKaynagi = z.infer<typeof ResimKaynagi>;

export function kucukResimAnahtari(kisa_ad: string): string {
  return kisa_ad.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

async function indir(adres: string, getir: typeof fetch) {
  const sinyal = AbortSignal.timeout(ZAMAN_ASIMI_MS);
  let url = new URL(adres);
  for (let yonlendirme = 0; ; yonlendirme++) {
    if (url.protocol !== "https:") throw new Error("küçük resim adresi HTTPS olmalı");
    const yanit = await getir(url, { redirect: "manual", signal: sinyal });
    try {
      if (YONLENDIRMELER.has(yanit.status)) {
        const konum = yanit.headers.get("location");
        if (!konum || yonlendirme >= 3) throw new Error("küçük resim yönlendirmesi geçersiz");
        url = new URL(konum, url);
        continue;
      }
      const tur = yanit.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
      const bicimler = GIRIS_BICIMLERI.get(tur);
      if (!yanit.ok || !bicimler || yanit.body === null || Number(yanit.headers.get("content-length")) > AZAMI_BAYT) {
        throw new Error("küçük resim yanıtı geçersiz");
      }
      const okuyucu = yanit.body.getReader();
      const parcalar: Uint8Array[] = [];
      let boyut = 0;
      try {
        for (;;) {
          const { done, value } = await okuyucu.read();
          if (done) break;
          boyut += value.byteLength;
          if (boyut > AZAMI_BAYT) throw new Error("küçük resim çok büyük");
          parcalar.push(value);
        }
      } finally {
        okuyucu.releaseLock();
      }
      return { baytlar: Buffer.concat(parcalar, boyut), bicimler };
    } finally {
      void yanit.body?.cancel().catch(() => undefined);
    }
  }
}

function jpegYap(baytlar: Buffer, bicimler: string, env: NodeJS.ProcessEnv): Promise<Buffer> {
  return new Promise((coz, reddet) => {
    const ffmpeg = execFile("ffmpeg", [
      "-nostdin", "-v", "error", "-protocol_whitelist", "pipe", "-format_whitelist", bicimler, "-i", "pipe:0",
      "-vf", "scale=400:225:force_original_aspect_ratio=increase,crop=400:225:exact=1,setsar=1",
      "-frames:v", "1", "-c:v", "mjpeg", "-f", "image2pipe", "pipe:1",
    ], { env, encoding: "buffer", timeout: ZAMAN_ASIMI_MS, killSignal: "SIGKILL" }, (hata, cikti) => {
      if (hata || cikti.length === 0) reddet(hata ?? new Error("küçük resim dönüştürülemedi"));
      else coz(cikti);
    });
    ffmpeg.stdin?.on("error", reddet);
    ffmpeg.stdin?.end(baytlar);
  });
}

export class OyunKucukResimleri {
  private readonly indirmeler = new Map<string, Promise<void>>();
  private readonly basarisiz = new Map<string, number>();
  private readonly kok: string;

  constructor(private readonly depo: string, private readonly env: NodeJS.ProcessEnv,
    onbellek: string | undefined, private readonly kilitli: () => boolean, private readonly getir: typeof fetch = fetch) {
    this.kok = path.resolve(onbellek || path.join(os.homedir(), "Library", "Caches", "shorts-studyo"));
  }

  private kaynak(anahtar: string): ResimKaynagi | undefined {
    const oyunlar = OyunAyari.safeParse(depoAyariOku(this.depo)).data?.oyunlar;
    return oyunlar && Object.hasOwn(oyunlar, anahtar) ? ResimKaynagi.safeParse(oyunlar[anahtar]).data : undefined;
  }

  oyun(oyun: Oyun | null | undefined) {
    if (!oyun) return null;
    const anahtar = kucukResimAnahtari(oyun.kisa_ad);
    const kucuk_resim = adGecerli(anahtar) && this.kaynak(anahtar) ? `/api/oyun/${anahtar}/kucuk-resim` : null;
    return { ...oyun, kucuk_resim };
  }

  private dizin(): string {
    const dizin = path.join(gercekYol(this.kok), "oyun-resim");
    const bilgi = fs.lstatSync(dizin, { throwIfNoEntry: false });
    if ((bilgi && !bilgi.isDirectory()) || gercekYol(dizin) !== dizin) throw new Error("küçük resim dizini geçersiz");
    return dizin;
  }

  private onbellekten(anahtar: string, range: string | undefined): Response | null {
    const yol = path.join(this.dizin(), `${anahtar}.jpg`);
    if (!fs.lstatSync(yol, { throwIfNoEntry: false })) return null;
    return medyaYaniti(yol, "image/jpeg", range);
  }

  private async kaydet(anahtar: string, kaynak: ResimKaynagi): Promise<void> {
    try {
      const { baytlar, bicimler } = await indir(kaynak.kucuk_resim_url, this.getir);
      if (this.kilitli()) throw new Error("küçük resim dönüştürme kilitli");
      const jpeg = await jpegYap(baytlar, bicimler, this.env);
      if (this.kilitli()) throw new Error("küçük resim kaydetme kilitli");
      const dizin = this.dizin();
      fs.mkdirSync(dizin, { recursive: true });
      const meta = path.join(dizin, `${anahtar}.json`);
      jsonYaz(meta, { ...kaynak, indirme_zamani: new Date().toISOString() });
      try {
        metinYaz(path.join(dizin, `${anahtar}.jpg`), jpeg);
      } catch (hata) {
        fs.rmSync(meta, { force: true });
        throw hata;
      }
    } catch (hata) {
      this.basarisiz.set(anahtar, Date.now() + TEKRAR_MS);
      throw hata;
    } finally {
      this.indirmeler.delete(anahtar);
    }
  }

  async yanit(anahtar: string, range: string | undefined): Promise<Response> {
    if (adGecerli(anahtar)) {
      try {
        const mevcut = this.onbellekten(anahtar, range);
        if (mevcut) return mevcut;
        const simdi = Date.now();
        for (const [ad, son] of this.basarisiz) if (son <= simdi) this.basarisiz.delete(ad);
        const kaynak = this.kaynak(anahtar);
        if (kaynak && !this.kilitli() && !this.basarisiz.has(anahtar)) {
          let indirme = this.indirmeler.get(anahtar);
          if (!indirme) {
            indirme = this.kaydet(anahtar, kaynak);
            this.indirmeler.set(anahtar, indirme);
          }
          await indirme;
          const yeni = this.onbellekten(anahtar, range);
          if (yeni) return yeni;
        }
      } catch {
        // Okunamayan ya da indirilemeyen resim için istemci baş harf rozetini gösterir.
      }
    }
    throw new Bulunamadi("oyun küçük resmi bulunamadı");
  }
}
