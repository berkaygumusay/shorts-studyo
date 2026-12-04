import { cocukBaslat } from "./cocuk.js";
import { promises as dns, type LookupAddress, type LookupAllOptions } from "node:dns";
import { addAbortListener } from "node:events";
import fs from "node:fs";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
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

// BlockList IPv4 ile eşlenmiş IPv6 adreslerini karşılaştırabildiği için aileleri ayrı tut.
const ENGELLI_IPV4 = new BlockList();
for (const [adres, onek] of [
  ["0.0.0.0", 32], ["10.0.0.0", 8], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.168.0.0", 16], ["224.0.0.0", 4],
] as const) ENGELLI_IPV4.addSubnet(adres, onek);
const ENGELLI_IPV6 = new BlockList();
for (const [adres, onek] of [
  ["::", 128], ["::1", 128], ["::ffff:0:0", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
] as const) ENGELLI_IPV6.addSubnet(adres, onek, "ipv6");

const ResimKaynagi = z.object({
  kucuk_resim_url: z.string(),
  kaynak_sayfa: z.url({ protocol: /^https$/ }),
  lisans_notu: z.string(),
});
const OyunAyari = z.object({ oyunlar: z.record(z.string(), z.unknown()) });
type ResimKaynagi = z.infer<typeof ResimKaynagi>;
type HttpsSecenekleri = { agent: https.Agent; servername: string; signal: AbortSignal };
type ResimYaniti = Pick<Response, "status" | "ok" | "headers"> & { body: ReadableStream<Uint8Array> | null };
export type OyunResmiGetir = (url: URL, secenekler: HttpsSecenekleri) => Promise<ResimYaniti>;
export type OyunResmiCoz = (host: string, secenekler: LookupAllOptions) => Promise<LookupAddress[]>;

export function kucukResimAnahtari(kisa_ad: string): string {
  return kisa_ad.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function genelAdres(adres: string, aile: number): boolean {
  if (aile !== isIP(adres)) return false;
  if (aile === 4) return !ENGELLI_IPV4.check(adres);
  return aile === 6 && !ENGELLI_IPV6.check(adres, "ipv6");
}

async function adresleriCoz(host: string, coz: OyunResmiCoz, sinyal: AbortSignal): Promise<LookupAddress[]> {
  sinyal.throwIfAborted();
  let dinleyici: Disposable | undefined;
  try {
    return await Promise.race([
      coz(host, { all: true }),
      new Promise<never>((_coz, reddet) => {
        dinleyici = addAbortListener(sinyal, () => reddet(sinyal.reason));
      }),
    ]);
  } finally {
    dinleyici?.[Symbol.dispose]();
  }
}

const httpsGetir: OyunResmiGetir = (url, secenekler) => new Promise((coz, reddet) => {
  https.get(url, { ...secenekler, headers: { "Accept-Encoding": "identity" } }, (yanit) => {
    const status = yanit.statusCode ?? 0;
    const headers = new Headers();
    for (const ad of ["location", "content-type", "content-length"] as const) {
      const deger = yanit.headers[ad];
      if (deger !== undefined) headers.set(ad, deger);
    }
    const body = Readable.toWeb(yanit, {
      strategy: { highWaterMark: yanit.readableHighWaterMark, size: (parca: Uint8Array) => parca.byteLength },
    }) as unknown as ReadableStream<Uint8Array>;
    coz({ status, headers, body, ok: status >= 200 && status < 300 });
  }).once("error", reddet);
});

async function indir(adres: string, getir: OyunResmiGetir, coz: OyunResmiCoz) {
  const sinyal = AbortSignal.timeout(ZAMAN_ASIMI_MS);
  let url = new URL(adres);
  for (let yonlendirme = 0; ; yonlendirme++) {
    if (url.protocol !== "https:") throw new Error("küçük resim adresi HTTPS olmalı");
    if (url.username || url.password) throw new Error("küçük resim adresi kimlik bilgisi içeremez");
    const host = url.hostname.startsWith("[") ? url.hostname.slice(1, -1) : url.hostname;
    const adresler = await adresleriCoz(host, coz, sinyal);
    const secilen = adresler[0];
    const aile = isIP(host);
    // Node, URL'de doğrudan verilen IP için ajanın lookup işlevini çağırmaz.
    if (!secilen || (aile && !genelAdres(host, aile)) || adresler.some(({ address, family }) => !genelAdres(address, family))) {
      throw new Error("küçük resim adresi genel IP adresine çözümlenmiyor");
    }
    sinyal.throwIfAborted();
    const agent = new https.Agent({
      keepAlive: false,
      lookup: (_host, secenekler, callback) => {
        if (secenekler.all) callback(null, [secilen]);
        else callback(null, secilen.address, secilen.family);
      },
    });
    let yanit: ResimYaniti | undefined;
    try {
      yanit = await getir(url, { agent, servername: aile === 0 ? host : "", signal: sinyal });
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
      void yanit?.body?.cancel().catch(() => undefined);
      agent.destroy();
    }
  }
}

function jpegYap(baytlar: Buffer, bicimler: string, env: NodeJS.ProcessEnv): Promise<Buffer | null> {
  return new Promise((coz, reddet) => {
    const genelHata = () => new Error("küçük resim dönüştürülemedi");
    let girdiHatasi = false;
    let boyut = 0;
    const cikti: Buffer[] = [];
    const ffmpeg = cocukBaslat("ffmpeg", [
      "-nostdin", "-v", "error", "-protocol_whitelist", "pipe", "-format_whitelist", bicimler, "-i", "pipe:0",
      "-vf", "scale=400:225:force_original_aspect_ratio=increase,crop=400:225:exact=1,setsar=1",
      "-frames:v", "1", "-c:v", "mjpeg", "-f", "image2pipe", "pipe:1",
    ], { env }, ["pipe", "pipe", "pipe"]);
    const zaman = setTimeout(() => ffmpeg.kill("SIGKILL"), ZAMAN_ASIMI_MS);
    ffmpeg.on("error", () => { clearTimeout(zaman); reddet(genelHata()); });
    ffmpeg.stdout.on("data", (parca: Buffer) => {
      boyut += parca.length;
      if (boyut > 1024 * 1024) ffmpeg.kill("SIGKILL");
      else cikti.push(parca);
    });
    ffmpeg.stderr.resume();
    ffmpeg.on("close", (kod, sinyal) => {
      clearTimeout(zaman);
      // Kapanış sinyali doğrudan süreci sonlandırabilir veya FFmpeg 255 ile çıkabilir.
      if (sinyal === "SIGTERM" || sinyal === "SIGINT" || kod === 255) coz(null);
      else if (kod !== 0 || girdiHatasi || boyut === 0 || boyut > 1024 * 1024) reddet(genelHata());
      else coz(Buffer.concat(cikti, boyut));
    });
    ffmpeg.stdin?.on("error", () => { girdiHatasi = true; });
    ffmpeg.stdin?.end(baytlar);
  });
}

export class OyunKucukResimleri {
  private readonly indirmeler = new Map<string, Promise<void>>();
  private readonly basarisiz = new Map<string, number>();
  private readonly kok: string;

  constructor(private readonly depo: string, private readonly env: NodeJS.ProcessEnv,
    onbellek: string | undefined, private readonly kilitli: () => boolean,
    private readonly getir: OyunResmiGetir = httpsGetir, private readonly coz: OyunResmiCoz = dns.lookup) {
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
    let jpeg: Buffer | null;
    try {
      const { baytlar, bicimler } = await indir(kaynak.kucuk_resim_url, this.getir, this.coz);
      if (this.kilitli()) return;
      jpeg = await jpegYap(baytlar, bicimler, this.env);
    } catch (hata) {
      this.basarisiz.set(anahtar, Date.now() + TEKRAR_MS);
      throw hata;
    }
    if (jpeg === null || this.kilitli()) return;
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
            indirme = this.kaydet(anahtar, kaynak).finally(() => this.indirmeler.delete(anahtar));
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
