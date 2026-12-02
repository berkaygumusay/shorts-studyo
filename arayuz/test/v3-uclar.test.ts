// docs/api-v3.md 4.2, 4.3, 4.4, 4.13: salt okunur uçlar + ornekler/v3 sözleşme testi.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import type { LookupAddress } from "node:dns";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import type { ClientRequest, IncomingMessage } from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AjanModelleri } from "../src/ajan-modelleri.js";
import { Butunluk } from "../src/butunluk.js";
import { metniDondur } from "../src/dondur.js";
import { isYaz } from "../src/durum.js";
import { IsAkisi } from "../src/is-akisi.js";
import { Motor } from "../src/motor.js";
import { Oturum } from "../src/oturum.js";
import { kucukResimAnahtari, type OyunResmiGetir } from "../src/oyun-kucuk-resmi.js";
import { OlayYayini, Rezervasyon, Sira } from "../src/sira.js";
import { sunucuyuKur, type IsArayuzu, type KesifArayuzu, type SunucuBagimliliklari } from "../src/sunucu.js";
import { IsKaydiSemasi, KesifSemasi, type IsKaydi } from "../src/tipler.js";
import { SahteAjan } from "./yardimci/sahte-ajan.js";
import { kesitKanaliYaz, KESIT } from "./yardimci/kanal.js";
import { OZELLIKLER } from "../src/yetenekler.js";
import type { Kokler } from "../src/yollar.js";

const PORT = 4318;
const TOKEN = "a1".repeat(32);
const CEREZ = "b2".repeat(32);
const ORNEK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "ornekler", "v3");
const ornek = (ad: string): any => JSON.parse(fs.readFileSync(path.join(ORNEK, `${ad}.json`), "utf8"));
const sha = (b: string): string => createHash("sha256").update(b).digest("hex");

let t: string;
let k: Kokler;
let kayitlar: Record<string, Record<string, unknown>>;
let kilitli: boolean;
let app: ReturnType<typeof sunucuyuKur>;
let sira: Sira;

function kur(
  ek: Pick<SunucuBagimliliklari, "bakimSiniri" | "oyunResmiGetir" | "oyunResmiCoz"> = {},
  kuyruk = new Sira(),
  yayinTest?: { ajan: SahteAjan; tara: ReturnType<typeof vi.fn<(arg: string[]) => string>> },
): void {
  sira = kuyruk;
  const degerler = [TOKEN, CEREZ];
  const oturum = new Oturum(() => degerler.shift() ?? "d4".repeat(32));
  oturum.degistir(TOKEN);
  const motor = new Motor(k, async (_komut, arg) => ({
    kod: 0, err: "", out: yayinTest?.tara(arg) ?? JSON.stringify({
      ...ornek("muzik"), ogeler: ornek("muzik").ogeler.map((oge: object) => ({ ...oge, tur: "muzik" })),
    }),
  }), {});
  const butunluk = { get kilitli() { return kilitli; }, get kilitNedeni() { return null; } };
  const yayin = new OlayYayini();
  const akis = new IsAkisi({ k, motor, sira, yayin, butunluk: yayinTest ? new Butunluk(k) : butunluk as Butunluk,
    rezervasyon: new Rezervasyon(), ajan: yayinTest?.ajan ?? { calistir: async () => { throw new Error("salt okunur test"); } },
    diskBosGb: () => 12.5, kesifOku: () => null });
  const is = {
    listele: () => Object.keys(kayitlar),
    oku: (ad: string) => (ad in kayitlar ? (kayitlar[ad] as unknown as IsKaydi) : null),
    taslakOku: () => ornek("is").taslak,
    durdur: akis.durdur.bind(akis),
    yayinOner: akis.yayinOner.bind(akis),
    onayliMetinOku: akis.onayliMetinOku.bind(akis),
    cekimYenidenDurumu: akis.cekimYenidenDurumu.bind(akis),
    varyantlarOku: akis.varyantlarOku.bind(akis),
    muzikDegisimDurumu: akis.muzikDegisimDurumu.bind(akis),
  };
  const kesifKaydi = KesifSemasi.parse(ornek("kesif"));
  app = sunucuyuKur({
    k,
    kesif: { listele: () => [kesifKaydi.kimlik], oku: (kimlik: string) => (kimlik === kesifKaydi.kimlik ? kesifKaydi : null) } as unknown as KesifArayuzu,
    is: is as unknown as IsArayuzu,
    sira,
    modeller: new AjanModelleri({ isler: k.isler, sira }),
    motor,
    yayin,
    oturum,
    port: PORT,
    diskBosGb: () => 12.5,
    turler: { gizem: { ad: "Gizem", aciklama: "açıklama", uretilebilir: true, sorgular: ["{oyun} mystery"], oyun: kesifKaydi.oyun } },
    butunluk,
    ...ek,
  });
}

function ist(yol: string, s: { cerez?: string | null; method?: string; govde?: unknown } = {}): Promise<Response> {
  const baslik: Record<string, string> = { Host: `127.0.0.1:${PORT}` };
  if (s.cerez !== null) baslik.Cookie = `arayuz_oturum=${s.cerez ?? CEREZ}`;
  if (s.method === "POST") baslik["X-Arayuz"] = "1";
  if (s.govde !== undefined) baslik["Content-Type"] = "application/json";
  return Promise.resolve(app.request(`http://127.0.0.1:${PORT}${yol}`, {
    method: s.method ?? "GET", headers: baslik, body: JSON.stringify(s.govde),
  }));
}
const json = async (yol: string): Promise<any> => (await ist(yol)).json();

function dosya(yol: string, icerik: string | Buffer): void {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, icerik);
}

function ozet(kok: string): string[] {
  const cikti: string[] = [];
  const yuru = (d: string): void => {
    for (const a of fs.readdirSync(d).sort()) {
      const y = path.join(d, a);
      const st = fs.lstatSync(y);
      cikti.push(`${path.relative(kok, y)}|${st.isDirectory() ? "d" : st.isSymbolicLink() ? "l" : "f"}|${st.size}|${st.mtimeMs}`);
      if (st.isDirectory()) yuru(y);
    }
  };
  yuru(kok);
  return cikti;
}

const RAPOR = [
  "# KONTROL — iyi.mp4",
  "",
  "| Madde | Sonuç | Ayrıntı |",
  "|---|---|---|",
  "| Biçim 1080x1920 30 fps | EVET | 1080x1920 30/1, 31.47 sn, 41.6 MB |",
  "| Süre 25-45 sn (danışman önerisi; düşürmez) | UYARI | 47.0 sn |",
  "| İzin durumu (bilgi; düşürmez) | BİLGİ | A: izin | B: yok |",
  "",
  "## SENTEZ §6 yayın öncesi listesi",
  "",
  "| # | Soru | Cevap |",
  "|---|---|---|",
  "| 1 | 0,2 sn karesi sıradan olmayan bir şey gösteriyor mu? | İNSAN/AJAN: `kontrol/kare-0.2.png` |",
  "",
].join("\n");

const adimSure = (adim: string, ms: number | null, sonuc = "bitti") => ({ adim, baslangic: "2026-11-25T18:00:00.000Z", bitis: ms === null ? null : "2026-11-25T18:00:30.000Z", sure_ms: ms, sonuc });

beforeEach(() => {
  t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "v3-")));
  k = { depo: path.join(t, "depo"), isler: path.join(t, "depo", "isler"), kuyruk: path.join(t, "depo", "kuyruk"), inceleme: path.join(t, "depo", "inceleme"), kesif: path.join(t, "depo", "kesif"), islenen: path.join(t, "depo", "islenen.jsonl") };
  for (const d of [k.depo, k.isler, k.kuyruk, k.inceleme, k.kesif]) fs.mkdirSync(d, { recursive: true });
  kesitKanaliYaz(k.depo);
  kilitli = false;
  kayitlar = {};
  kur();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(t, { recursive: true, force: true });
});

const bitenIs = (ek: Record<string, unknown> = {}): Record<string, unknown> => ({ ...IsKaydiSemasi.parse(ornek("is").kayit), ...ek });

it("test kipinde açık yol verilmedikçe ev dizinindeki yükleme kaydı okunmaz", async () => {
  const ev = path.join(t, "ev");
  const paket = "2026-11-30-harici";
  const yukleme = {
    video_id: "Abc_012-xYz", url: "https://youtu.be/Abc_012-xYz", gorunurluk: "gizli",
    kanal: "@ornek.kanal", zaman: "2026-11-30T11:12:13.000Z",
  };
  vi.stubEnv("ARAYUZ_TEST", "1");
  vi.stubEnv("HOME", ev);
  vi.stubEnv("MOTOR_YUKLEME_KAYDI", undefined);
  fs.copyFileSync(new URL("../../ayar.json", import.meta.url), path.join(k.depo, "ayar.json"));
  const kayitYolu = path.join(ev, "Library", "Application Support", "shorts-studyo", "yuklemeler.jsonl");
  dosya(kayitYolu, JSON.stringify({ paket, ...yukleme }) + "\n");
  dosya(path.join(k.inceleme, paket, "harici.mp4"), "v");
  kur();

  expect(await json(`/api/paket/${paket}`)).toHaveProperty("yukleme", null);
  vi.stubEnv("MOTOR_YUKLEME_KAYDI", kayitYolu);
  expect(await json(`/api/paket/${paket}`)).toHaveProperty("yukleme", yukleme);
});

describe("oyun küçük resmi (§4.22)", () => {
  const yol = "/api/oyun/rdr2/kucuk-resim";
  const kaynak = {
    kucuk_resim_url: "https://example.invalid/resim.png",
    kaynak_sayfa: "https://example.invalid/oyun",
    lisans_notu: "Uygulama içi tanıtım görseli",
  };
  const onbellek = () => path.join(t, "onbellek", "oyun-resim");
  function ayarla(url = kaynak.kucuk_resim_url) {
    dosya(path.join(k.depo, "ayar.json"), JSON.stringify({ oyunlar: { rdr2: { ...kaynak, kucuk_resim_url: url } } }));
  }
  const genelAdres = { address: "93.184.216.34", family: 4 };
  function resmiKur(getir: OyunResmiGetir, coz: (host: string) => Promise<LookupAddress[]> = async () => [genelAdres]) {
    kur({ oyunResmiGetir: getir, oyunResmiCoz: coz });
  }
  const pngUret = () => execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=green:s=640x300",
    "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "pipe:1"]);

  beforeEach(() => vi.stubEnv("SHORTS_ONBELLEK", path.dirname(onbellek())));

  it("kısa addaki ayraçları tireye dönüştürür", () => {
    expect(kucukResimAnahtari("GTA 6")).toBe("gta-6");
    expect(kucukResimAnahtari("  Oyun: 2! ")).toBe("oyun-2");
  });

  it("ayarsız oyun için bağlantıyı null ve uçtan 404 döndürür", async () => {
    const getir = vi.fn<OyunResmiGetir>();
    resmiKur(getir);
    expect((await json("/api/turler"))[0].oyun).toHaveProperty("kucuk_resim", null);
    expect((await json("/api/kesif/k-ornek00001")).oyun).toHaveProperty("kucuk_resim", null);
    expect((await ist(yol)).status).toBe(404);
    expect(getir).not.toHaveBeenCalled();
  });

  it("bütünlük kilitliyken önbellek yoksa indirme başlatmaz", async () => {
    ayarla();
    const getir = vi.fn<OyunResmiGetir>().mockResolvedValue(new Response(null, { status: 503 }));
    resmiKur(getir);
    kilitli = true;
    expect((await ist(yol)).status).toBe(404);
    expect(getir).not.toHaveBeenCalled();
  });

  it("eşzamanlı istekler için bir kez indirir, JPEG ve kaynak kaydını önbellekten sunar", async () => {
    ayarla();
    const png = pngUret();
    const getir = vi.fn<OyunResmiGetir>().mockImplementation(async (url) => String(url).endsWith("resim.png")
      ? new Response(null, { status: 302, headers: { location: "/son.png" } })
      : new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } }));
    const ikinciAdres = { address: "2606:4700::1111", family: 6 };
    const coz = vi.fn().mockResolvedValueOnce([genelAdres]).mockResolvedValueOnce([ikinciAdres]);
    resmiKur(getir, coz);
    expect((await json("/api/turler"))[0].oyun).toHaveProperty("kucuk_resim", yol);
    expect((await json("/api/kesif/k-ornek00001")).oyun).toHaveProperty("kucuk_resim", yol);
    const cevaplar = await Promise.all([ist(yol), ist(yol)]);
    const jpg = fs.readFileSync(path.join(onbellek(), "rdr2.jpg"));
    kilitli = true;
    for (const cevap of [...cevaplar, await ist(yol)]) {
      expect(cevap.status).toBe(200);
      expect(cevap.headers.get("Content-Type")).toBe("image/jpeg");
      expect(Buffer.from(await cevap.arrayBuffer())).toEqual(jpg);
    }
    expect(getir.mock.calls.map(([url]) => String(url))).toEqual([kaynak.kucuk_resim_url, "https://example.invalid/son.png"]);
    expect(coz.mock.calls).toEqual([["example.invalid", { all: true }], ["example.invalid", { all: true }]]);
    for (const [i, [url, secenek]] of getir.mock.calls.entries()) {
      const adres = i === 0 ? genelAdres : ikinciAdres;
      expect(secenek.servername).toBe(url.hostname);
      const callback = vi.fn();
      secenek.agent.options.lookup!(url.hostname, { all: false }, callback);
      expect(callback).toHaveBeenLastCalledWith(null, adres.address, adres.family);
      secenek.agent.options.lookup!(url.hostname, { all: true }, callback);
      expect(callback).toHaveBeenLastCalledWith(null, [adres]);
    }
    const bilgi = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,width,height", "-of", "json", "pipe:0"], { input: jpg });
    expect(JSON.parse(bilgi.toString()).streams).toEqual([{ codec_name: "mjpeg", width: 400, height: 225 }]);
    const meta = JSON.parse(fs.readFileSync(path.join(onbellek(), "rdr2.json"), "utf8"));
    expect(meta).toEqual({ ...kaynak, indirme_zamani: expect.any(String) });
    expect(new Date(meta.indirme_zamani).toISOString()).toBe(meta.indirme_zamani);
    expect(fs.readdirSync(onbellek()).sort()).toEqual(["rdr2.jpg", "rdr2.json"]);
  });

  it("doğrulanmış DNS adresini gerçek HTTPS taşımasının ajanına verir", async () => {
    ayarla();
    const png = pngUret();
    const httpsGet = vi.spyOn(https, "get").mockImplementation((_url, _secenek, cevap) => {
      const govde = Object.assign(new PassThrough(), {
        statusCode: 200, headers: { "content-type": "image/png", "content-length": String(png.length) },
      });
      cevap?.(govde as unknown as IncomingMessage);
      govde.end(png);
      return new EventEmitter() as ClientRequest;
    });
    kur({ oyunResmiCoz: async () => [genelAdres] });
    const yanit = await ist(yol);
    expect(yanit.status).toBe(200);
    await yanit.arrayBuffer();
    expect(httpsGet).toHaveBeenCalledTimes(1);
    const [url, secenek] = httpsGet.mock.calls[0]!;
    expect(String(url)).toBe(kaynak.kucuk_resim_url);
    expect(secenek.servername).toBe("example.invalid");
    expect(secenek.agent).toBeInstanceOf(https.Agent);
    const lookup = (secenek.agent as https.Agent).options.lookup!;
    const callback = vi.fn();
    lookup("example.invalid", { all: true }, callback);
    expect(callback).toHaveBeenCalledWith(null, [genelAdres]);
  });

  it.each([
    ["127.0.0.1", 4], ["::1", 6], ["10.1.2.3", 4], ["172.31.9.10", 4], ["192.168.1.1", 4],
    ["fd12::1", 6], ["169.254.169.254", 4], ["fe80::1", 6], ["224.0.0.1", 4], ["ff02::1", 6],
    ["0.0.0.0", 4], ["::", 6], ["::ffff:127.0.0.1", 6], ["::ffff:5db8:d822", 6],
  ])("%s DNS yanıtında genel adres de olsa isteği engeller ve 404 yanıtını önbellekler", async (address, family) => {
    ayarla();
    const getir = vi.fn<OyunResmiGetir>().mockResolvedValue(new Response(null, { status: 503 }));
    const coz = vi.fn().mockResolvedValue([genelAdres, { address, family }]);
    resmiKur(getir, coz);
    expect((await ist(yol)).status).toBe(404);
    expect((await ist(yol)).status).toBe(404);
    expect(coz).toHaveBeenCalledTimes(1);
    expect(getir).not.toHaveBeenCalled();
  });

  it.each([
    ["https://127.0.0.1/resim.png", "127.0.0.1", 4],
    ["https://[::1]/resim.png", "::1", 6],
  ])("doğrudan IP adresini de denetler (%s)", async (url, address, family) => {
    ayarla(url);
    const coz = vi.fn().mockResolvedValue([{ address, family }]);
    const getir = vi.fn<OyunResmiGetir>().mockResolvedValue(new Response(null, { status: 503 }));
    resmiKur(getir, coz);
    expect((await ist(yol)).status).toBe(404);
    expect(coz).toHaveBeenCalledWith(address, { all: true });
    expect(getir).not.toHaveBeenCalled();
  });

  it("yerel adrese çözümlenen yönlendirme hedefine istek göndermez", async () => {
    ayarla();
    const getir = vi.fn<OyunResmiGetir>().mockImplementation(async () =>
      new Response(null, { status: 302, headers: { location: "https://yerel.invalid/resim.png" } }));
    const coz = vi.fn().mockResolvedValueOnce([genelAdres]).mockResolvedValueOnce([{ address: "::1", family: 6 }]);
    resmiKur(getir, coz);
    expect((await ist(yol)).status).toBe(404);
    expect((await ist(yol)).status).toBe(404);
    expect(coz.mock.calls).toEqual([["example.invalid", { all: true }], ["yerel.invalid", { all: true }]]);
    expect(getir.mock.calls.map(([url]) => String(url))).toEqual([kaynak.kucuk_resim_url]);
  });

  it("indirme sırasında kilitlenen kaydı kilit kalkınca yeniden dener", async () => {
    ayarla();
    const png = pngUret();
    const cevap = () => new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
    const getir = vi.fn<OyunResmiGetir>().mockImplementationOnce(async () => {
      kilitli = true;
      return cevap();
    }).mockImplementation(async () => cevap());
    resmiKur(getir);
    expect((await ist(yol)).status).toBe(404);
    expect(fs.existsSync(onbellek())).toBe(false);
    kilitli = false;
    const yanit = await ist(yol);
    expect(yanit.status).toBe(200);
    await yanit.arrayBuffer();
    expect(getir).toHaveBeenCalledTimes(2);
  });

  it.each([["sinyalle", "kill -TERM $$"], ["255 çıkış koduyla", "exit 255"]])(
    "%s sona erdirilen dönüştürmeyi sonraki istekte yeniden dener", async (_ad, komut) => {
      ayarla();
      const png = pngUret();
      const ffmpeg = path.join(k.depo, ".venv", "bin", "ffmpeg");
      dosya(ffmpeg, `#!/bin/sh\n${komut}\n`);
      fs.chmodSync(ffmpeg, 0o755);
      const getir = vi.fn<OyunResmiGetir>().mockImplementation(async () =>
        new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } }));
      resmiKur(getir);
      expect((await ist(yol)).status).toBe(404);
      expect(fs.existsSync(onbellek())).toBe(false);
      fs.unlinkSync(ffmpeg);
      const yanit = await ist(yol);
      expect(yanit.status).toBe(200);
      await yanit.arrayBuffer();
      expect(getir).toHaveBeenCalledTimes(2);
    },
  );

  it("geçici disk kayıt hatasından sonra yeniden dener", async () => {
    ayarla();
    const png = pngUret();
    const cevap = () => new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
    const getir = vi.fn<OyunResmiGetir>().mockImplementationOnce(async () => {
      dosya(onbellek(), "dizin yerine dosya");
      return cevap();
    }).mockImplementation(async () => cevap());
    resmiKur(getir);
    expect((await ist(yol)).status).toBe(404);
    fs.unlinkSync(onbellek());
    const yanit = await ist(yol);
    expect(yanit.status).toBe(200);
    await yanit.arrayBuffer();
    expect(getir).toHaveBeenCalledTimes(2);
  });

  const animasyonluWebpDestegi = /\bwebp_anim\b/.test(execFileSync("ffmpeg", ["-hide_banner", "-demuxers"], { encoding: "utf8" }));
  it.skipIf(!animasyonluWebpDestegi)("animasyonlu WebP'nin ilk karesini JPEG olarak sunar", async () => {
    ayarla();
    const animasyon = Buffer.from([
      "UklGRkQBAABXRUJQVlA4WAoAAAACAAAAnwAAWQAAQU5JTQYAAAAAAAAAAABBTk1GjAAAAAAAAAAAAJ8AAFkAAJYAAAJWUDggdAAAAJAIAJ0BKqAAWgA+bTaZSaQjIqEgiACADYlpbt/wL0C8AfoBI+00B+AAIwoaKEKBSJhdKMMa2kSNA50G1tIkaBzoNraRI0DnQbW0iRhAA",
      "P7woi//+QXLC65Gv//yA/5Af8gP/4/FpL0D33UIuoRdQiGTCAAAQU5NRoQAAAAAAAAAAACfAABZAACWAAAAVlA4IGwAAADUBwCdASqgAFoAPm0yk0mCCAAA2JaW7f8C9AvAH6ASPtNAAh95kFFc6frbKdwNza6dB/T/oKSyw6PG106D+n/QUllh0eMQAAD++SYv//kB//kB//kB//ID//iF3shmPw3pRMZ5wH+SgBYkAAA=",
    ].join(""), "base64");
    const getir = vi.fn<OyunResmiGetir>().mockResolvedValue(new Response(new Uint8Array(animasyon), { headers: { "Content-Type": "image/webp" } }));
    resmiKur(getir);
    const cevap = await ist(yol);
    expect(cevap.status).toBe(200);
    expect(cevap.headers.get("Content-Type")).toBe("image/jpeg");
    expect(Buffer.from(await cevap.arrayBuffer()).subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
  });

  it.each([
    ["http adresi", "http://example.invalid/resim.jpg", () => new Response(), 0],
    ["büyük gövde", kaynak.kucuk_resim_url, () => new Response(new Uint8Array(5 * 1024 * 1024 + 1), { headers: { "Content-Type": "image/png" } }), 1],
    ["yanlış içerik türü", kaynak.kucuk_resim_url, () => new Response("metin", { headers: { "Content-Type": "text/plain" } }), 1],
    ["http yönlendirmesi", kaynak.kucuk_resim_url, () => new Response(null, { status: 302, headers: { location: "http://example.invalid/resim.png" } }), 1],
    ["dördüncü yönlendirme", kaynak.kucuk_resim_url, () => new Response(null, { status: 307, headers: { location: "/tekrar.png" } }), 4],
    ["bozuk resim", kaynak.kucuk_resim_url, () => new Response("bozuk", { headers: { "Content-Type": "image/png" } }), 1],
  ] as const)("%s için 404 verir ve dosya yazmaz", async (_ad, url, cevap, cagri) => {
    ayarla(url);
    const getir = vi.fn<OyunResmiGetir>().mockImplementation(async () => cevap());
    resmiKur(getir);
    expect((await ist(yol)).status).toBe(404);
    expect((await ist(yol)).status).toBe(404);
    expect(getir).toHaveBeenCalledTimes(cagri);
    expect(fs.existsSync(onbellek()) ? fs.readdirSync(onbellek()) : []).toEqual([]);
  });

  it("başarısız indirmeyi bir saat sonra yeniden dener", async () => {
    ayarla();
    let simdi = Date.now();
    const saat = vi.spyOn(Date, "now").mockImplementation(() => simdi);
    const getir = vi.fn<OyunResmiGetir>().mockImplementation(async () => new Response(null, { status: 503 }));
    resmiKur(getir);
    try {
      expect((await ist(yol)).status).toBe(404);
      simdi += 3_599_999;
      expect((await ist(yol)).status).toBe(404);
      expect(getir).toHaveBeenCalledTimes(1);
      simdi++;
      expect((await ist(yol)).status).toBe(404);
      expect(getir).toHaveBeenCalledTimes(2);
    } finally {
      saat.mockRestore();
    }
  });

  it("geçersiz anahtarları ve önbellek bağlarını reddeder", async () => {
    const getir = vi.fn<OyunResmiGetir>();
    resmiKur(getir);
    const dis = path.join(t, "dis");
    dosya(path.join(dis, "rdr2.jpg"), "özel dosya");
    fs.mkdirSync(onbellek(), { recursive: true });
    fs.symlinkSync(path.join(dis, "rdr2.jpg"), path.join(onbellek(), "rdr2.jpg"));
    for (const anahtar of ["RDR2", "_rdr2", "x".repeat(65), "rdr2%0A", "%2e%2e%2fdis%2frdr2", "rdr2"]) {
      expect((await ist(`/api/oyun/${anahtar}/kucuk-resim`)).status).toBe(404);
    }
    fs.unlinkSync(path.join(onbellek(), "rdr2.jpg"));
    fs.rmdirSync(onbellek());
    fs.symlinkSync(dis, onbellek());
    expect((await ist(yol)).status).toBe(404);
    expect(getir).not.toHaveBeenCalled();
  });
});

describe("yetenekler", () => {
  it("çekim önerileri ve özgünlük yeteneklerini bildirir", async () => {
    const g = await json("/api/yetenekler");
    expect(g.ozellikler).toEqual(expect.arrayContaining(["cekim_onerileri", "ozgunluk"]));
    expect(g).toEqual(ornek("yetenekler"));
  });
  it("uygulanan v3 anahtarları bildirilir", async () => {
    const g = await json("/api/yetenekler");
    expect(g.ozellikler).toEqual(expect.arrayContaining(["asama_sureleri", "kontrol_yapisal", "cekimler", "bakim", "yukleme_kaydi", "ayni_konu_coklu", "paralel_uretim", "uygulamadan_yukle", "canli_surec", "yayin_varyasyonlari", "oyun_kucuk_resmi"]));
    expect(g.ozellikler).toEqual([...OZELLIKLER]);
  });
});

describe("GET /api/konu/:grup/karsilastir", () => {
  it("üç kardeşi sıra numarasıyla döndürür ve metin onayındaki kardeşin eksik ölçümlerini boş bırakır", async () => {
    const grup = "rdr2-ornek-konu";
    const ikinci = "a-ikinci";
    const ucuncu = "b-ucuncu";
    const yol = `/api/konu/${grup}/karsilastir`;
    const [ilkOrnek, bekleyenOrnek] = ornek("karsilastir").isler;
    const kanca = ilkOrnek.kanca as string;
    const kaynaklar = { A: { url: "https://www.youtube.com/watch?v=AAAAAAAAAAA" } };
    const olcumler = [
      { ad: "cekim_sayisi", deger: 1, birim: "adet" },
      { ad: "ortalama_cekim_sn", deger: 4, birim: "sn" },
      { ad: "cekim_sure_ss", deger: 0, birim: "sn" },
      { ad: "katmanli_pay", deger: 0, birim: "oran" },
      { ad: "kart_sayisi", deger: 0, birim: "adet" },
      { ad: "stil_hazir", deger: "klasik", birim: "kimlik" },
      { ad: "muzik", deger: "gecici", birim: "kimlik" },
    ];
    function tablo(ad: string, kt: number, hiz = 1): string {
      const metin = JSON.stringify({ ayar: { sure: 4 }, kaynaklar, cekimler: [{ bas: 0, son: 4, kaynak: "A", kt, hiz }] });
      dosya(path.join(k.isler, ad, "cekimler.json"), metin);
      dosya(path.join(k.isler, ad, "kaynaklar.json"), JSON.stringify(kaynaklar));
      return sha(metin);
    }
    kayitlar[ucuncu] = bitenIs({ ...bekleyenOrnek, kardes: { grup, sira: 3 }, onayli_metin_sha: null, cekimler_sha: null });
    dosya(path.join(k.isler, ucuncu, "taslak", "metin.json"), JSON.stringify({ metin: "Unapproved hook." }));
    kayitlar[ikinci] = bitenIs({
      kardes: { grup, sira: 2 }, baslik: "İkinci video", asama: "kurgu", durum: "calisiyor",
      cekimler_sha: tablo(ikinci, 6, 2), onayli_metin_sha: null,
    });
    const onayli_metin_sha = metniDondur(k, grup, `${kanca} Follow the tracks.`, []);
    kayitlar[grup] = bitenIs({ kardes: { grup, sira: 1 }, cekimler_sha: tablo(grup, 3), onayli_metin_sha });
    fs.rmSync(path.join(k.isler, grup, "kaynaklar.json"));
    dosya(path.join(k.isler, ikinci, "kaynaklar.json"), JSON.stringify({ A: { url: "https://youtu.be/BBBBBBBBBBB" } }));
    isYaz(k, grup, IsKaydiSemasi.parse(kayitlar[grup]));
    dosya(path.join(k.isler, grup, "KONTROL.md"), RAPOR.replace("| İzin durumu (bilgi; düşürmez) | BİLGİ | A: izin | B: yok |", "| Görüntü | HAYIR | Kötü |"));
    kayitlar.ilgisiz = bitenIs({ cekimler_sha: tablo("ilgisiz", 0) });

    const once = ozet(t);
    expect((await ist(yol, { cerez: null })).status).toBe(403);
    kilitli = true;
    const yanit = await ist(yol);
    expect(yanit.status).toBe(200);
    expect(await yanit.json()).toEqual({
      grup,
      isler: [
        { ...ilkOrnek, sure: 4, kontrol: { dusen: 1, uyari: 1 }, ozgunluk: olcumler, kaynak_ortusme: 0.25 },
        { ad: ikinci, baslik: "İkinci video", asama: "kurgu", durum: "calisiyor", kanca: null, sure: 4,
          kontrol: { dusen: 0, uyari: 0 }, ozgunluk: olcumler, kaynak_ortusme: 0.25 },
        { ...bekleyenOrnek, ad: ucuncu },
      ],
    });
    expect(ozet(t)).toEqual(once);

    kayitlar[ucuncu]!.cekimler_sha = tablo(ucuncu, 0);
    const g = await json(yol);
    expect(g.isler.map((i: { kaynak_ortusme: number | null }) => i.kaynak_ortusme)).toEqual([0.25, 0.25, 0.25]);

    tablo(ikinci, 3); // Kayıttaki SHA önceki tabloya ait.
    const bozuk = await json(yol);
    expect(bozuk.isler.map((i: { kaynak_ortusme: number | null }) => i.kaynak_ortusme)).toEqual([0.25, null, 0.25]);
  });

  it("grup bulunmuyorsa 404 döndürür", async () => {
    kayitlar.yok = bitenIs();
    expect((await ist("/api/konu/yok/karsilastir")).status).toBe(404);
  });
});

describe("ortak kurallar", () => {
  const yollar = ["/api/is/iyi/sureler", "/api/is/iyi/kontrol", "/api/is/iyi/cekimler", "/api/is/iyi/ozgunluk", "/api/bakim", "/api/paket/2026-11-21-ornek/kontrol"];
  it("çerezsiz 403; kilitliyken de çalışır; POST/HEAD 405 ya da 403", async () => {
    kayitlar.iyi = bitenIs();
    dosya(path.join(k.inceleme, "2026-11-21-ornek", "ornek.mp4"), "v");
    for (const y of yollar) {
      expect((await ist(y, { cerez: null })).status).toBe(403);
      expect((await ist(y, { method: "HEAD" })).status).toBe(405);
    }
    kilitli = true;
    for (const y of yollar) expect((await ist(y)).status).toBe(200);
  });

  it("bulunmayan iş ya da paket 404; geçersiz ad 400", async () => {
    for (const y of ["/api/is/yok/sureler", "/api/is/yok/kontrol", "/api/is/yok/cekimler", "/api/paket/2026-11-21-yok/kontrol"]) expect((await ist(y)).status).toBe(404);
    expect((await ist("/api/is/Kotu_Ad/sureler")).status).toBe(400);
    expect((await ist("/api/paket/gecersiz/kontrol")).status).toBe(404);
  });

  it("hiçbiri dosya yazmaz", async () => {
    kayitlar.iyi = bitenIs({ adim_sureleri: [adimSure("kur", 30000)] });
    dosya(path.join(k.isler, "iyi", "KONTROL.md"), RAPOR);
    dosya(path.join(k.isler, "iyi", "kaynak", "ham", "x.mp4"), "v");
    dosya(path.join(k.inceleme, "2026-11-21-ornek", "ornek.mp4"), "v");
    dosya(path.join(k.inceleme, "2026-11-21-ornek", "KONTROL.md"), RAPOR);
    const once = [ozet(k.isler), ozet(k.inceleme), ozet(k.depo)];
    for (const y of [...["/api/is/iyi/sureler", "/api/is/iyi/kontrol", "/api/is/iyi/cekimler", "/api/bakim"], "/api/paket/2026-11-21-ornek/kontrol"]) await ist(y);
    expect([ozet(k.isler), ozet(k.inceleme), ozet(k.depo)]).toEqual(once);
  });
});

describe("GET /api/is/:ad/sureler", () => {
  it("alan yoksa boş diziler", async () => {
    kayitlar.iyi = bitenIs();
    expect(await json("/api/is/iyi/sureler")).toEqual({ adimlar: [], toplam_ms: 0, tahmin: [] });
  });

  it("adımlar, deneme, toplam ve diğer işlerden ortanca tahmin", async () => {
    kayitlar.iyi = bitenIs({ adim_sureleri: [adimSure("kur", 30000), adimSure("kontrol", 8000, "hata"), adimSure("kontrol", null, "suruyor")] });
    kayitlar.a = bitenIs({ adim_sureleri: [adimSure("kontrol", 4000)] });
    kayitlar.b = bitenIs({ adim_sureleri: [adimSure("kontrol", 10000), adimSure("kur", 1, "hata")] });
    kayitlar.bozuk = { adim_sureleri: "x" };
    const g = await json("/api/is/iyi/sureler");
    expect(g.adimlar.map((e: any) => [e.adim, e.deneme, e.sonuc])).toEqual([["kur", 1, "bitti"], ["kontrol", 1, "hata"], ["kontrol", 2, "suruyor"]]);
    expect(g.adimlar[2]).toMatchObject({ bitis: null, sure_ms: null });
    expect(g.toplam_ms).toBe(38000);
    expect(g.tahmin).toEqual([{ adim: "kontrol", ortanca_ms: 7000, ornek: 2 }]);
  });
});

describe("sureler: tahmin önbelleği", () => {
  it("diğer işlerin kayıtları 10 sn önbellekten gelir; en yeni güncellenenler seçilir", async () => {
    let simdi = 5_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => simdi);
    kayitlar.iyi = bitenIs();
    kayitlar.a = bitenIs({ adim_sureleri: [adimSure("kontrol", 4000)] });
    let tahmin = (await json("/api/is/iyi/sureler")).tahmin;
    expect(tahmin).toEqual([{ adim: "kontrol", ortanca_ms: 4000, ornek: 1 }]);
    kayitlar.b = bitenIs({ adim_sureleri: [adimSure("kontrol", 10000)] });
    simdi += 9_999;
    tahmin = (await json("/api/is/iyi/sureler")).tahmin;
    expect(tahmin[0].ornek).toBe(1); // önbellekten
    simdi += 2;
    tahmin = (await json("/api/is/iyi/sureler")).tahmin;
    expect(tahmin).toEqual([{ adim: "kontrol", ortanca_ms: 7000, ornek: 2 }]);
  });

  it("500'den çok işte en yeni güncellenen 500 alınır", async () => {
    kayitlar.iyi = bitenIs();
    for (let i = 0; i < 502; i++) {
      kayitlar[`x${String(i).padStart(3, "0")}`] = bitenIs({ guncelleme: new Date(1_700_000_000_000 + i * 1000).toISOString(), adim_sureleri: [adimSure("paket", i + 1)] });
    }
    const g = await json("/api/is/iyi/sureler");
    expect(g.tahmin).toHaveLength(1);
    expect(g.tahmin[0].ornek).toBeLessThanOrEqual(500);
    // en eski iki iş (x000, x001) dışarıda kalır; en küçük örnek 3 değil mi: ortanca en yeni 500 örnekten hesaplanır (3..502)
    expect(g.tahmin[0].ornek).toBe(500);
    expect(g.tahmin[0].ortanca_ms).toBe(Math.round((252 + 253) / 2));
  });
});

describe("özgünlük: karşılaştırma geçmişi", () => {
  it("en yeni 200 işi 10 sn önbellekler ve güncel tablonun SHA'sını her istekte doğrular", async () => {
    let simdi = 5_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => simdi);
    const tablo = JSON.stringify({ kaynaklar: {}, cekimler: [{ bas: 0, son: 2 }] });
    const tabloSha = sha(tablo);
    const kalip = { acilis: "soguk-acilis", ritim: "hizli", kart: "isaretli" };
    const isKur = (ad: string, guncelleme: number) => {
      kayitlar[ad] = bitenIs({ cekimler_sha: tabloSha, guncelleme: new Date(guncelleme).toISOString(), kalip });
      dosya(path.join(k.isler, ad, "cekimler.json"), tablo);
    };
    isKur("asil", 0);
    for (let i = 0; i < 201; i++) isKur(`is-${i}`, i);
    const oku = () => json("/api/is/asil/ozgunluk");
    const ilk = await oku();
    expect(ilk.karsilastirilan).toBe(200);
    expect(ilk.benzerler.map((b: { is: string }) => b.is)).toEqual(Array.from({ length: 10 }, (_, i) => `is-${200 - i}`));

    isKur("en-yeni", 1000);
    simdi += 9_999;
    expect(await oku()).toEqual(ilk);
    simdi++;
    expect((await oku()).benzerler[0].is).toBe("en-yeni");
    dosya(path.join(k.isler, "asil", "cekimler.json"), "{}");
    expect(await oku()).toEqual({ karsilastirilan: 0, olcumler: [], benzerler: [] });
  });
});

describe("kontrol uçları", () => {
  it("iş: kontrol adımı bitti/hata iken ayrıştırılır; sürerken ve dosya yokken var:false", async () => {
    kayitlar.iyi = bitenIs();
    expect((await json("/api/is/iyi/kontrol")).var).toBe(false); // dosya yok
    dosya(path.join(k.isler, "iyi", "KONTROL.md"), RAPOR);
    const g = await json("/api/is/iyi/kontrol");
    expect(g).toMatchObject({ var: true, video: "iyi.mp4", gecti: true, dusen: [], uyari: ["Süre 25-45 sn (danışman önerisi; düşürmez)"] });
    expect(g.maddeler[2]).toEqual({ madde: "İzin durumu (bilgi; düşürmez)", sonuc: "BİLGİ", ayrinti: "A: izin | B: yok" });
    kayitlar.iyi = bitenIs({ adimlar: { ...ornek("is").kayit.adimlar, kontrol: "suruyor" }, durum: "calisiyor", paket: null });
    expect((await json("/api/is/iyi/kontrol")).var).toBe(false);
    kayitlar.iyi = bitenIs({ adimlar: { ...ornek("is").kayit.adimlar, kontrol: "hata" }, durum: "hata" });
    expect((await json("/api/is/iyi/kontrol")).var).toBe(true);
  });

  it("kurcalanmış işte boş; rapor son kontrol koşusundan eskiyse var:false (süre kaydı yoksa eskisi gibi)", async () => {
    dosya(path.join(k.isler, "iyi", "KONTROL.md"), RAPOR);
    const mtime = fs.statSync(path.join(k.isler, "iyi", "KONTROL.md")).mtimeMs;
    kayitlar.iyi = bitenIs({ kurcalandi: true });
    expect((await json("/api/is/iyi/kontrol")).var).toBe(false);
    const kontrolKaydi = (bas: number) => ({ adim: "kontrol", baslangic: new Date(bas).toISOString(), bitis: null, sure_ms: null, sonuc: "suruyor" });
    kayitlar.iyi = bitenIs({ adim_sureleri: [kontrolKaydi(mtime + 60_000)] }); // koşu rapordan sonra başladı: dosya önceki turdan
    expect((await json("/api/is/iyi/kontrol")).var).toBe(false);
    kayitlar.iyi = bitenIs({ adim_sureleri: [kontrolKaydi(mtime - 60_000)] });
    expect((await json("/api/is/iyi/kontrol")).var).toBe(true);
    kayitlar.iyi = bitenIs({ adim_sureleri: [] });
    expect((await json("/api/is/iyi/kontrol")).var).toBe(true);
  });

  it("bitmiş ve paketi olan iş: kontrol adımı bitmedi görünse de iş dizinindeki rapor okunur", async () => {
    kayitlar.iyi = bitenIs({ adimlar: { ...ornek("is").kayit.adimlar, kontrol: "bekliyor" }, durum: "bitti", paket: path.join(k.inceleme, "2026-11-21-iyi") });
    dosya(path.join(k.isler, "iyi", "KONTROL.md"), RAPOR);
    expect((await json("/api/is/iyi/kontrol")).var).toBe(true);
  });

  it("bağ KONTROL.md ve çözülemeyen biçim var:false", async () => {
    kayitlar.iyi = bitenIs();
    dosya(path.join(t, "disari.md"), RAPOR);
    fs.mkdirSync(path.join(k.isler, "iyi"), { recursive: true });
    fs.symlinkSync(path.join(t, "disari.md"), path.join(k.isler, "iyi", "KONTROL.md"));
    expect((await json("/api/is/iyi/kontrol")).var).toBe(false);
    fs.rmSync(path.join(k.isler, "iyi", "KONTROL.md"));
    dosya(path.join(k.isler, "iyi", "KONTROL.md"), "# Kontrol\ngeçti\n");
    expect(await json("/api/is/iyi/kontrol")).toEqual({ var: false, video: null, gecti: null, maddeler: [], liste: [], dusen: [], uyari: [] });
  });

  it("paket: raporu okur; raporsuz paket var:false; bağ KONTROL.md var:false", async () => {
    const d = path.join(k.inceleme, "2026-11-21-ornek");
    dosya(path.join(d, "ornek.mp4"), "v");
    expect((await json("/api/paket/2026-11-21-ornek/kontrol")).var).toBe(false);
    dosya(path.join(d, "KONTROL.md"), RAPOR.replace("\"| Biçim", "| Biçim").replace(/EVET \| 1080/, "HAYIR | 1080"));
    const g = await json("/api/paket/2026-11-21-ornek/kontrol");
    expect(g).toMatchObject({ var: true, gecti: false, dusen: ["Biçim 1080x1920 30 fps"] });
    fs.rmSync(path.join(d, "KONTROL.md"));
    dosya(path.join(t, "disari.md"), RAPOR);
    fs.symlinkSync(path.join(t, "disari.md"), path.join(d, "KONTROL.md"));
    expect((await json("/api/paket/2026-11-21-ornek/kontrol")).var).toBe(false);
  });
});

describe("GET /api/is/:ad/cekimler", () => {
  const TABLO = {
    ayar: { sure: 31.445 },
    kaynaklar: { A: { dosya: "kaynak/A.mp4", kanal: "K", etiket: "@k", url: "https://x.test/a" } },
    cekimler: [{ bas: 0, son: 2, kaynak: "A", kt: 85, kadraj: [{ u: 0, x: 0.5, y: 0.6, z: 1 }], isaret: [{ sx: 1, sy: 1, r: 1, bas: 0, son: 1 }] }],
  };
  it("sha yoksa var:false; sha eşleşince tablo; kaynaklar_var diske bağlı", async () => {
    kayitlar.iyi = bitenIs({ cekimler_sha: null });
    expect((await json("/api/is/iyi/cekimler")).var).toBe(false);
    const metin = JSON.stringify(TABLO);
    dosya(path.join(k.isler, "iyi", "cekimler.json"), metin);
    kayitlar.iyi = bitenIs({ cekimler_sha: sha(metin) });
    let g = await json("/api/is/iyi/cekimler");
    expect(g).toMatchObject({ var: true, sha: sha(metin), sure_sn: 31.445, kaynaklar_var: false });
    expect(g.cekimler[0]).toMatchObject({ sira: 0, kaynak: "A", hiz: 1, altyazi: true, katmanlar: ["isaret"], oneriler: [] });
    dosya(path.join(k.isler, "iyi", "kaynak", "ham", "a.mp4"), "v");
    fs.symlinkSync("ham/a.mp4", path.join(k.isler, "iyi", "kaynak", "A.mp4"));
    g = await json("/api/is/iyi/cekimler");
    expect(g.kaynaklar_var).toBe(true);
  });
});

describe("GET /api/bakim", () => {
  it("boyutları sayar ve 10 sn önbellekler", async () => {
    dosya(path.join(k.isler, "a", "kaynak", "ham", "x.mp4"), Buffer.alloc(1000));
    dosya(path.join(k.inceleme, "2026-11-21-ornek", "ornek.mp4"), Buffer.alloc(500));
    kayitlar.a = bitenIs();
    let simdi = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => simdi);
    const g1 = await json("/api/bakim");
    expect(g1.kalemler.find((e: any) => e.anahtar === "paketler")).toMatchObject({ boyut: 500, adet: 1 });
    expect(g1.isler).toEqual([{ ad: "a", boyut: 1000, kaynak_boyut: 1000, durum: "bitti", yuklendi: false }]);
    expect(g1.toplam).toBe(1500);
    dosya(path.join(k.isler, "a", "yeni.bin"), Buffer.alloc(77));
    simdi += 9_999;
    expect((await json("/api/bakim")).toplam).toBe(1500); // önbellekten
    simdi += 2;
    expect((await json("/api/bakim")).toplam).toBe(1577);
  });

  it("eşzamanlı istekler tek yürüyüşü paylaşır", async () => {
    dosya(path.join(k.isler, "a", "x"), "1");
    const oku = vi.spyOn(fs.promises, "readdir");
    await Promise.all([json("/api/bakim"), json("/api/bakim"), json("/api/bakim")]);
    const tek = oku.mock.calls.length;
    oku.mockClear();
    await json("/api/bakim"); // önbellekten
    expect(oku.mock.calls.length).toBe(0);
    expect(tek).toBeGreaterThan(0);
    expect(tek).toBeLessThan(10);
  });

  it("sınır aşılırsa eksik:true", async () => {
    for (let i = 0; i < 20; i++) dosya(path.join(k.isler, "a", `d${i}`, "f"), "1");
    kur({ bakimSiniri: { azamiGirdi: 5 } });
    expect((await json("/api/bakim")).eksik).toBe(true);
  });
});

// ---- ornekler/v3 sözleşmesi: örnek ile gerçek yanıtın anahtar kümesi aynı mı? ----
function birlestir(dizi: unknown[]): unknown {
  const nesneler = dizi.filter((x) => x !== null && typeof x === "object" && !Array.isArray(x)) as Record<string, unknown>[];
  if (nesneler.length === 0) return dizi.find((x) => x !== null && typeof x === "object") ?? null;
  const o: Record<string, unknown> = {};
  for (const n of nesneler) for (const [a, v] of Object.entries(n)) o[a] = a in o && o[a] !== null && typeof o[a] === "object" ? birlestirIki(o[a], v) : (o[a] ?? v);
  return o;
}
const birlestirIki = (a: unknown, b: unknown): unknown => (b !== null && typeof b === "object" ? birlestir([a, b]) : a);
// Anahtarı veri olan sözlükler (aşama adı → değer): örnek yalnız bir anahtar gösterir, anahtar kümesi karşılaştırılmaz.
const SOZLUKLER = new Set(["$.asamalar", "$.asama_adlari", "$.gecerli"]);
// Fixture, `sureler` için kayda `adim_sureleri` ekler; belgede `GET /api/is/:ad` gövdesi için listelenmiş bir alan değildir (rapora not).
const NOT_EDILEN = new Set(["$.kayit.adim_sureleri"]);
/** Anahtar kümesi farkları. Bir tarafta null/boş/ilkel olan düğümün altına inilmez (null alanlar şekil değiştirebilir). */
function fark(ornekDeger: unknown, gercek: unknown, yol = "$"): string[] {
  const dizi = (x: unknown): x is unknown[] => Array.isArray(x);
  if (dizi(ornekDeger) && dizi(gercek)) {
    if (ornekDeger.length === 0 || gercek.length === 0) return [];
    return fark(birlestir(ornekDeger), birlestir(gercek), `${yol}[]`);
  }
  const nes = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);
  if (nes(ornekDeger) && nes(gercek)) {
    const f: string[] = [];
    if (SOZLUKLER.has(yol)) return f;
    for (const a of new Set([...Object.keys(ornekDeger), ...Object.keys(gercek)])) {
      if (NOT_EDILEN.has(`${yol}.${a}`)) continue;
      if (!(a in ornekDeger)) f.push(`${yol}.${a}: yalnız gerçek yanıtta`);
      else if (!(a in gercek)) f.push(`${yol}.${a}: yalnız örnekte`);
      else f.push(...fark(ornekDeger[a], gercek[a], `${yol}.${a}`));
    }
    return f;
  }
  if (dizi(ornekDeger) !== dizi(gercek) && ornekDeger !== null && gercek !== null) return [`${yol}: şekil farkı (dizi/nesne)`];
  return [];
}

describe("ornekler/v3 sözleşmesi (örnek anahtar kümesi = gerçek yanıt)", () => {
  it("durum ve kuyruk iki şeridi gösterir, silme ve durdurma ön koşunun durumunu bildirir", async () => {
    kur({}, new Sira({ onKosuAcik: () => true }));
    const kayit = IsKaydiSemasi.parse(ornek("is").kayit);
    kayitlar.film = kayit;
    isYaz(k, "film", kayit);
    let ajanBitti!: () => void;
    let motorBitti!: () => void;
    const ajan = new Promise<void>((c) => { ajanBitti = c; });
    const motor = new Promise<void>((c) => { motorBitti = c; });
    const a = sira.ekle("is:ajan", () => ajan);
    const durdurVeSil = () => Promise.all([
      ist("/api/is/film/durdur", { method: "POST" }),
      ist("/api/is/film/sil", { method: "POST", govde: { onay: "film" } }),
    ]);
    let tasimaYanitlari: Promise<Response[]> | undefined;
    const b = sira.ekle("is:film", async () => {}, {
      onKosu: async () => {
        await motor;
        return "duraklat";
      },
      tasima: () => { tasimaYanitlari = durdurVeSil(); },
    });
    const c = sira.ekle("bakim", async () => {});
    const cakismalariDogrula = async (yanitlar: Promise<Response[]>, kod: string) => {
      for (const r of await yanitlar) {
        expect(r.status).toBe(409);
        expect(await r.json()).toMatchObject({ kod });
      }
    };
    try {
      void sira.ajanda(true);
      expect((await json("/api/durum")).sira).toEqual({
        calisan: "is:ajan",
        calisanlar: [{ etiket: "is:ajan", serit: "ajan" }, { etiket: "is:film", serit: "motor" }],
        bekleyenler: ["bakim"],
      });
      expect(await json("/api/kuyruk")).toMatchObject({
        calisan: { etiket: "is:ajan", sira: 0, serit: "ajan" },
        calisanlar: [{ etiket: "is:ajan", sira: 0, serit: "ajan" }, { etiket: "is:film", sira: 0, serit: "motor" }],
        bekleyenler: [{ etiket: "bakim", sira: 1, serit: null }],
      });
      const sirala = await ist("/api/kuyruk/sirala", { method: "POST", govde: { etiketler: ["bakim"] } });
      expect(sirala.status).toBe(200);
      expect((await sirala.json()).calisanlar).toHaveLength(2);
      await cakismalariDogrula(durdurVeSil(), "calisiyor");
      motorBitti();
      await sira.ajanda(false);
      expect(await json("/api/kuyruk")).toMatchObject({
        calisanlar: [{ etiket: "is:ajan", sira: 0, serit: "motor" }],
        bekleyenler: [{ etiket: "is:film", sira: 1, serit: null }, { etiket: "bakim", sira: 2, serit: null }],
      });
      await cakismalariDogrula(durdurVeSil(), "sirada");
    } finally {
      motorBitti();
      ajanBitti();
      await Promise.all([a, b, c]);
    }
    expect(tasimaYanitlari).toBeDefined();
    await cakismalariDogrula(tasimaYanitlari!, "sirada");
    expect(fs.existsSync(path.join(k.isler, "film", "is.json"))).toBe(true);
  });

  it.each(["muzik-degisim", "cekim-yeniden"])("%s yalnız o işin bitmiş varyantlarını sayar", async (uc) => {
    const kayit = IsKaydiSemasi.parse(ornek("is").kayit);
    isYaz(k, "varyantli", kayit);
    isYaz(k, "varyantsiz", kayit);
    const [varyant] = ornek("varyantlar").ogeler;
    dosya(path.join(k.isler, "varyantli", "ara", "varyantlar.json"), JSON.stringify({ ogeler: [
      varyant,
      { ...varyant, kimlik: "v-2", durum: "eski", medya: null },
      { ...varyant, kimlik: "v-3", durum: "hata", medya: null },
    ] }));
    for (const [ad, sayi] of [["varyantli", 1], ["varyantsiz", 0]] as const) {
      const yanit = await ist(`/api/is/${ad}/${uc}`);
      expect(yanit.status).toBe(200);
      expect(await yanit.json()).toMatchObject({ durum: "yok", eskiyecek_varyant: sayi });
    }
  });

  it("yayın, yapılacaklar ve kuyruk örnekleriyle aynı anahtarları döndürür", async () => {
    const ad = "rdr2-ornek-konu";
    const p = path.join(k.inceleme, `2026-11-27-${ad}`);
    kayitlar[ad] = bitenIs({ paket: p });
    dosya(path.join(p, "kapak", "kapak.json"), JSON.stringify({ adaylar: [{ sira: 1, zaman: 0.5, netlik: 10.2, dosya: "kapak-1.jpg" }] }));
    dosya(path.join(k.isler, ad, "kaynaklar.json"), JSON.stringify({ A: { kanal: "A", url: "https://example.invalid/a" } }));
    dosya(path.join(k.isler, ".arayuz-todo.json"), JSON.stringify([{ ...ornek("todolar").ogeler[0], kimlik: "t-0123456789" }]));
    kur();
    let coz!: () => void;
    const blok = new Promise<void>((c) => { coz = c; });
    const calisan = sira.ekle(`is:${ad}`, () => blok);
    try {
      for (const [ornekAd, yol] of [["yayin", `/api/is/${ad}/yayin`], ["todolar", "/api/todolar"], ["kuyruk", "/api/kuyruk"]] as const) {
        const r = await ist(yol);
        expect(r.status).toBe(200);
        const g = await r.json();
        expect(fark(ornek(ornekAd), g)).toEqual([]);
      }
    } finally {
      coz();
      await calisan;
    }
  });

  it("yayın ajanını sırada çalıştırır ve yalnız taramada bulunanları güncel sayar", async () => {
    const ad = "rdr2-ornek-konu";
    const dizin = path.join(k.isler, ad);
    const paket = path.join(k.inceleme, "2026-11-27-" + ad);
    const onayli = "Look inside RDR2. Follow the tracks.";
    const kayit = IsKaydiSemasi.parse(bitenIs({ paket }));
    const onayli_metin_sha = metniDondur(k, ad, onayli, []);
    isYaz(k, ad, { ...kayit, onayli_metin_sha });
    kayitlar[ad] = kayit;
    const mevcut = { basliklar: ["RDR2 A", "RDR2 B", "RDR2 C"], aciklama: "Eski", sabit_yorum: "Yorum", hashtag: ["#Oyun"] };
    dosya(path.join(dizin, "paket.json"), JSON.stringify(mevcut));
    dosya(path.join(paket, "YAYIN.md"), "");
    kesitKanaliYaz(k.depo, { yayin: { ...KESIT.yayin, sabit_hashtag: ["#Kanal1"] } });
    const gecerli = {
      basliklar: ["RDR2 Tracks", "RDR2 Trail", "RDR2 Clue"],
      aciklamalar: ["Follow the tracks.", "Look at the trail."],
      hashtag: [{ etiket: "#Gercek", kaynak: "guncel", neden: "Tarama" }, { etiket: "#Konu", kaynak: "guncel", neden: "Uydurma tarama" },
        { etiket: "#GTA_6", kaynak: "konu", neden: "Geçersiz etiket" }],
    };
    const ajan = new SahteAjan({ yayin_oner: [
      { cikti: gecerli },
      { cikti: { ...gecerli, aciklamalar: ["Tek açıklama"] } },
      { cikti: { ...gecerli, basliklar: ["Oyun yok", "RDR2 Trail", "RDR2 Clue"] } },
    ] });
    const tara = vi.fn(() => JSON.stringify([{ etiket: "#Gercek", sayi: 2, tarih_bilinmiyor: true }]));
    kur({}, new Sira(), { ajan, tara });
    const sonuc = path.join(dizin, "yayin-varyasyonlari.json");
    const beklenen = { ...gecerli, hashtag: [gecerli.hashtag[0]] };
    let coz!: () => void;
    const blok = new Promise<void>((c) => { coz = c; });
    const calisan = sira.ekle("is:baska", () => blok);
    const oner = () => ist(`/api/is/${ad}/yayin/oner`, { method: "POST", govde: {} });
    try {
      expect((await oner()).status).toBe(202);
      expect(sira.bekleyenler()).toEqual([`yayin_oner:${ad}`]);
      expect((await json("/api/kuyruk")).bekleyenler).toEqual(expect.arrayContaining([
        expect.objectContaining({ etiket: `yayin_oner:${ad}`, tur: "yayin_oner", ad }),
      ]));
      expect(ajan.cagrilar).toHaveLength(0);
    } finally {
      coz();
      await calisan;
      await sira.bosalt();
    }
    expect(tara.mock.calls).toEqual([[["tara", `--etiketler=${kayit.oyun.kisa_ad} ${kayit.baslik}`]]]);
    expect(ajan.cagrilar[0]).toMatchObject({
      asama: "yayin_oner", oturum: null,
      girdi: {
        oyun: kayit.oyun, tur: kayit.tur, baslik: kayit.baslik, metin: onayli.trim() + "\n",
        mevcut_paket: mevcut, guncel_etiketler: [{ etiket: "#Gercek", sayi: 2, tarih_bilinmiyor: true }],
        sabit_hashtag: ["#Kanal1"],
      },
    });
    expect(JSON.parse(fs.readFileSync(sonuc, "utf8"))).toEqual(beklenen);
    expect((await json(`/api/is/${ad}/yayin`)).varyasyonlar).toEqual(beklenen);
    for (const _ of [0, 1]) {
      expect((await oner()).status).toBe(202);
      await sira.bosalt();
      expect(JSON.parse(fs.readFileSync(sonuc, "utf8"))).toEqual(beklenen);
    }
    expect(ajan.cagrilar).toHaveLength(3);
    dosya(sonuc, JSON.stringify({ ...beklenen, hashtag: [...beklenen.hashtag, gecerli.hashtag[2]] }));
    expect((await json(`/api/is/${ad}/yayin`)).varyasyonlar).toEqual(beklenen);
  });

  async function kosu(): Promise<Record<string, [unknown, unknown]>> {
    // Gerçekçi bir iş: örnek kaydı gerçek şemadan geçirilir (şema örnekten sapıyorsa fark burada görünür).
    const metin = JSON.stringify({
      ayar: { sure: 31.445, stil_hazir: "sinema" },
      kaynaklar: { A: { dosya: "kaynak/A.mp4", kanal: "Örnek Kanal 1", etiket: "@ornek1", url: "https://www.youtube.com/watch?v=aaaaaaaaaaa" } },
      cekimler: [{ bas: 0, son: 2, kaynak: "A", kt: 85, hiz: 1, altyazi: true, isaret: [{ sx: 1, sy: 1, r: 1, bas: 0, son: 1 }], kadraj: [{ u: 0, x: 0.5, y: 0.6, z: 1 }] }],
    });
    const isAdi = "rdr2-ornek-konu";
    const dizin = path.join(k.isler, isAdi);
    dosya(path.join(dizin, "cekimler.json"), metin);
    dosya(path.join(dizin, "KONTROL.md"), RAPOR);
    dosya(path.join(dizin, "paket.json"), JSON.stringify(ornek("is").yayin));
    dosya(path.join(dizin, "kaynak", "ham", "a.mp4"), "v");
    dosya(path.join(k.inceleme, "2026-11-21-ornek", "ornek.mp4"), "v");
    dosya(path.join(k.inceleme, "2026-11-21-ornek", "YAYIN.md"), ["# YAYIN — ornek", "", "## Başlık önerileri", "", "1. A", "2. B", "", "## Açıklama taslağı", "", "```", "x", "```", "", "## Sabit yorum önerisi", "", "```", "y", "```", ""].join("\n"));
    const kayit = { ...IsKaydiSemasi.parse(ornek("is").kayit), cekimler_sha: sha(metin), adim_sureleri: [adimSure("kur", 31600), adimSure("kontrol", null, "suruyor")] } as Record<string, unknown>;
    dosya(path.join(k.isler, "diger", "cekimler.json"), metin);
    kayitlar = { [isAdi]: kayit, diger: { ...kayit, adim_sureleri: [adimSure("kontrol", 7900)] } };
    const onayli_metin_sha = metniDondur(k, isAdi, "Look inside RDR2. Follow the tracks.", []);
    isYaz(k, isAdi, { ...IsKaydiSemasi.parse(kayit), onayli_metin_sha });
    dosya(path.join(dizin, "taslak", "metin.json"), JSON.stringify({ kanca_varyantlari: [" A clue in RDR2. "] }));
    const [varyant] = ornek("varyantlar").ogeler;
    dosya(path.join(dizin, "ara", "varyantlar.json"), JSON.stringify({ ogeler: [{ ...varyant, cekimler_sha: "a".repeat(64) }] }));
    dosya(path.join(dizin, "ara", "muzik-degisim.json"), JSON.stringify({ durum: "bitti", hata: null, muzik: { kimlik: "m-abcdefghij", ad: "Ses", gecici: false } }));
    fs.copyFileSync(new URL("../../ayar.json", import.meta.url), path.join(k.depo, "ayar.json"));
    kur();
    const stiller = ornek("stiller");
    const stil = stiller.ogeler[0];
    // §4.6'nın örneği kısaltılmış: brif boyut, ağırlık, etkin renk ve tüm renk sözlüğünü istiyor.
    stil.altyazi = { boyut: stil.altyazi.boy, buyuk_harf: stil.altyazi.buyuk_harf, agirlik: "Black", etkin_renk: "vurgu" };
    Object.assign(stil.renkler, { beyaz: "", gri: "", kirmizi: "", siyah: "", panel_zemin: "" });
    const muzik = ornek("muzik");
    // Motorun müzik/SFX ayrımı brifte izin verilen tek ek katalog alanıdır.
    muzik.ogeler[0].tur = "muzik";
    return {
      durum: [ornek("durum"), await json("/api/durum")],
      turler: [ornek("turler"), await json("/api/turler")],
      kesif: [ornek("kesif"), await json("/api/kesif/k-ornek00001")],
      is: [{ ...ornek("is"), muzik: null }, await json(`/api/is/${isAdi}`)],
      paketler: [ornek("paketler"), await json("/api/paketler")],
      paket: [ornek("paket"), await json("/api/paket/2026-11-21-ornek")],
      yetenekler: [ornek("yetenekler"), await json("/api/yetenekler")],
      "ajan-modeller": [ornek("ajan-modeller"), await json("/api/ajan/modeller")],
      oncelik: [ornek("oncelik"), await json("/api/oncelik")],
      uretim: [ornek("uretim"), await json("/api/uretim")],
      "is-sureler": [ornek("is-sureler"), await json(`/api/is/${isAdi}/sureler`)],
      kontrol: [ornek("kontrol"), await json(`/api/is/${isAdi}/kontrol`)],
      cekimler: [ornek("cekimler"), await json(`/api/is/${isAdi}/cekimler`)],
      ozgunluk: [ornek("ozgunluk"), await json(`/api/is/${isAdi}/ozgunluk`)],
      bakim: [ornek("bakim"), await json("/api/bakim")],
      stiller: [stiller, await json("/api/stiller")],
      marka: [ornek("marka"), await json("/api/marka")],
      muzik: [muzik, await json("/api/muzik")],
      "cekim-yeniden": [ornek("cekim-yeniden"), await json(`/api/is/${isAdi}/cekim-yeniden`)],
      varyantlar: [ornek("varyantlar"), await json(`/api/is/${isAdi}/varyantlar`)],
      "muzik-degisim": [ornek("muzik-degisim"), await json(`/api/is/${isAdi}/muzik-degisim`)],
    };
  }

  it("anahtar kümeleri aynı", async () => {
    const r = await kosu();
    const farklar: Record<string, string[]> = {};
    for (const [ad, [o, g]] of Object.entries(r)) {
      const f = fark(o, g);
      if (f.length > 0) farklar[ad] = f;
    }
    expect(farklar).toEqual({});
    const karakter = "A clue in RDR2. Follow the tracks.".length;
    expect(r.varyantlar?.[1]).toMatchObject({
      adaylar: [{ kanca: " A clue in RDR2. ", karakter }],
      ucret: { saglayici: "cartesia", karakter, govde_karakter: "Follow the tracks.".length },
    });
  });

  it("özgünlük salt okunurdur ve olmayan iş 404 döner", async () => {
    const r = await kosu();
    const sonuc = r.ozgunluk?.[1];
    expect(sonuc).toMatchObject({
      karsilastirilan: 1,
      olcumler: expect.arrayContaining([expect.objectContaining({ ad: "cekim_sayisi" })]),
      benzerler: [expect.objectContaining({ is: "diger", ortak: ["stil", "ritim_benzer"] })],
    });
    const once = ozet(k.isler);
    expect((await ist("/api/is/rdr2-ornek-konu/ozgunluk")).status).toBe(200);
    expect((await ist("/api/is/yok/ozgunluk")).status).toBe(404);
    expect(ozet(k.isler)).toEqual(once);
  });
});
