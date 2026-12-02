import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kesitKanaliYaz } from "./yardimci/kanal.js";
import { AjanModelleri } from "../src/ajan-modelleri.js";
import { Butunluk } from "../src/butunluk.js";
import { isYaz } from "../src/durum.js";
import { IsAkisi } from "../src/is-akisi.js";
import { Motor, type Calistirici } from "../src/motor.js";
import { Oturum } from "../src/oturum.js";
import { OlayYayini, Rezervasyon, Sira } from "../src/sira.js";
import { sunucuyuKur, type KesifArayuzu } from "../src/sunucu.js";
import { IsKaydiSemasi, type IsKaydi } from "../src/tipler.js";
import type { Kokler } from "../src/yollar.js";

const PORT = 4318;
const AD = "ornek-konu";
const TOKEN = "a1".repeat(32);
const CEREZ = "b2".repeat(32);
const TASLAK = `/api/is/${AD}/taslak`;
const DURDUR = `/api/is/${AD}/durdur`;
const MEDYA = `/api/is/${AD}/medya/taslak`;
const TABLO = { kaynaklar: { A: { dosya: "kaynak/A.mp4" } }, cekimler: [{ kaynak: "A", bas: 0, son: 1 }] };
const ORNEK = IsKaydiSemasi.parse(JSON.parse(fs.readFileSync(new URL("../ornekler/v3/is.json", import.meta.url), "utf8")).kayit);
const BOS = { durum: "yok", cekimler_sha: null, uretim: null, sure_ms: null, genislik: null, yukseklik: null };

let kok: string;
let k: Kokler;
let dizin: string;
let video: string;
let sonucYolu: string;
let sira: Sira;
let akis: IsAkisi;
let butunluk: Butunluk;
let app: ReturnType<typeof sunucuyuKur>;
let motorKancasi: (sinyal: AbortSignal) => number | Promise<number>;
let olc: () => { w: number; h: number; sure: number | null };

const yaz = (yol: string, icerik: string): void => {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, icerik);
};

const tabloYaz = (tablo = TABLO): string => {
  const metin = JSON.stringify(tablo);
  yaz(path.join(dizin, "cekimler.json"), metin);
  return createHash("sha256").update(metin).digest("hex");
};

function hazirla(ek: Partial<IsKaydi> = {}): IsKaydi {
  yaz(path.join(dizin, "ham", "kaynak.mp4"), "kaynak");
  fs.mkdirSync(path.join(dizin, "kaynak"));
  fs.symlinkSync("../ham/kaynak.mp4", path.join(dizin, "kaynak", "A.mp4"));
  const kayit = { ...ORNEK, cekimler_sha: tabloYaz(), paket: path.join(k.inceleme, AD), ...ek };
  isYaz(k, AD, kayit);
  return IsKaydiSemasi.parse(kayit);
}

function istek(yol: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers({ Host: `127.0.0.1:${PORT}`, Cookie: `arayuz_oturum=${CEREZ}` });
  new Headers(init.headers).forEach((deger, ad) => headers.set(ad, deger));
  return Promise.resolve(app.request(`http://127.0.0.1:${PORT}${yol}`, { ...init, headers }));
}

const post = (govde: string | null = "{}", headers: Record<string, string> = {}): Promise<Response> =>
  istek(TASLAK, { method: "POST", body: govde, headers: { "Content-Type": "application/json", "X-Arayuz": "1", ...headers } });
const durum = async (): Promise<unknown> => {
  const yanit = await istek(TASLAK);
  expect(yanit.status).toBe(200);
  return yanit.json();
};

function kapi<T>(): { promise: Promise<T>; resolve: (deger: T) => void } {
  let resolve!: (deger: T) => void;
  const promise = new Promise<T>((coz) => { resolve = coz; });
  return { promise, resolve };
}

const calistirici = vi.fn<Calistirici>(async (_komut, arg, sec) => {
  expect(arg).toEqual(["taslak", AD]);
  const kod = await motorKancasi(sec.sinyal!);
  if (kod === 0) yaz(video, "taslak-video");
  return { kod, out: "", err: kod === 0 ? "" : "taslak çöktü" };
});

beforeEach(() => {
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "taslak-api-")));
  k = { depo: kok, isler: path.join(kok, "isler"), kuyruk: path.join(kok, "kuyruk"), inceleme: path.join(kok, "inceleme"), kesif: path.join(kok, "kesif"), islenen: path.join(kok, "islenen.jsonl") };
  kesitKanaliYaz(k.depo);
  for (const klasor of [k.isler, k.kuyruk, k.inceleme, k.kesif]) fs.mkdirSync(klasor);
  dizin = path.join(k.isler, AD);
  video = path.join(dizin, "cikti", `${AD}-taslak.mp4`);
  sonucYolu = path.join(dizin, "ara", "taslak.json");
  motorKancasi = () => 0;
  olc = () => ({ w: 540, h: 960, sure: 1 });
  calistirici.mockClear();
  sira = new Sira();
  butunluk = new Butunluk(k);
  const yayin = new OlayYayini();
  akis = new IsAkisi({
    k, sira, butunluk, yayin, motor: new Motor(k, calistirici, {}), rezervasyon: new Rezervasyon(),
    ajan: { calistir: vi.fn(() => { throw new Error("ajan çalışmamalı"); }) },
    diskBosGb: () => 50, kesifOku: () => null, boyutOlcer: () => olc(),
  });
  const degerler = [TOKEN, CEREZ];
  const oturum = new Oturum(() => degerler.shift()!);
  oturum.degistir(TOKEN);
  app = sunucuyuKur({ k, is: akis, sira, butunluk, yayin, oturum, port: PORT, diskBosGb: () => 50, motor: new Motor(k, calistirici, {}),
    kesif: { listele: () => [] } as unknown as KesifArayuzu, modeller: new AjanModelleri({ isler: k.isler, sira }), turler: {} });
});

afterEach(async () => {
  await sira.bosalt();
  fs.rmSync(kok, { recursive: true, force: true });
});

describe("taslak önizleme", () => {
  it("bulunmayan işte 404, dondurulmuş tablosu olmayan işte tablo_yok döner", async () => {
    expect((await post()).status).toBe(404);
    expect((await istek(TASLAK)).status).toBe(404);
    hazirla({ cekimler_sha: null });
    expect(await durum()).toEqual(BOS);
    const yanit = await post();
    expect(yanit.status).toBe(409);
    expect(await yanit.json()).toEqual({ hata: "çekim tablosu yok; önce kurgu", kod: "tablo_yok" });
    expect(calistirici).not.toHaveBeenCalled();
  });

  it("kullanılan kaynak silinmişse kaynak_yok döner", async () => {
    hazirla();
    fs.unlinkSync(path.join(dizin, "ham", "kaynak.mp4"));
    const yanit = await post();
    expect(yanit.status).toBe(409);
    expect(await yanit.json()).toEqual({ hata: "kaynak videolar silinmiş; taslak üretilemez", kod: "kaynak_yok" });
    expect(calistirici).not.toHaveBeenCalled();
  });

  it("video varken sonuç dosyası yoksa ya da bozuksa yok döner", async () => {
    hazirla();
    yaz(video, "taslak-video");
    expect(await durum()).toEqual(BOS);
    yaz(sonucYolu, "bozuk JSON");
    expect(await durum()).toEqual(BOS);
    yaz(sonucYolu, JSON.stringify({ durum: "hazir" }));
    expect(await durum()).toEqual(BOS);
  });

  it("kurcalanmış işte taslak isteğini reddeder", async () => {
    hazirla({ kurcalandi: true });
    const yanit = await post();
    expect(yanit.status).toBe(422);
    expect(await yanit.json()).toEqual({ hata: "iş kurcalandı; konuyu yeniden seç" });
    await sira.bosalt();
    expect(calistirici).not.toHaveBeenCalled();
    expect(fs.existsSync(sonucYolu)).toBe(false);
  });

  it("202 sonrası sonucu saklar, iş kaydına ve ana çıktıya dokunmaz", async () => {
    const kayit = hazirla();
    const anaVideo = path.join(dizin, "cikti", `${AD}.mp4`);
    yaz(anaVideo, "ana-video");
    const yanit = await post();
    expect(yanit.status).toBe(202);
    expect(await yanit.json()).toEqual(kayit);
    await sira.bosalt();
    const beklenen = { durum: "hazir", cekimler_sha: kayit.cekimler_sha, uretim: expect.any(String), sure_ms: expect.any(Number), genislik: 540, yukseklik: 960 };
    const sonuc = await durum();
    expect(sonuc).toEqual(beklenen);
    const disk = JSON.parse(fs.readFileSync(sonucYolu, "utf8"));
    expect(disk).toEqual({ ...beklenen, hata: null });
    expect(disk.sure_ms).toBeGreaterThanOrEqual(0);
    expect(new Date(disk.uretim).toISOString()).toBe(disk.uretim);
    expect(akis.oku(AD)).toEqual(kayit);
    expect(fs.readFileSync(anaVideo, "utf8")).toBe("ana-video");
    expect(calistirici).toHaveBeenCalledTimes(1);
    fs.unlinkSync(video);
    expect(await durum()).toMatchObject({ durum: "yok" });
  });

  it("çalışan taslağı durdurur ve önceki taslak sonucunu ve iş kaydını korur", async () => {
    const kayit = hazirla();
    expect((await post()).status).toBe(202);
    await sira.bosalt();
    const oncekiDurum = await durum();
    const oncekiSonuc = fs.readFileSync(sonucYolu);
    const isDosyasi = path.join(dizin, "is.json");
    const oncekiIs = fs.readFileSync(isDosyasi);
    const basladi = kapi<boolean>();
    const bitir = kapi<number>();
    let iptal = false;
    motorKancasi = (sinyal) => {
      const iptalEdildi = new Promise<never>((_coz, red) => {
        sinyal.addEventListener("abort", () => {
          iptal = true;
          red(new DOMException("iş iptal edildi", "AbortError"));
        }, { once: true });
      });
      basladi.resolve(true);
      return Promise.race([iptalEdildi, bitir.promise]);
    };
    try {
      expect((await post()).status).toBe(202);
      expect(await Promise.race([basladi.promise, sira.bosalt()])).toBe(true);
      expect(await durum()).toMatchObject({ durum: "hazirlaniyor" });
      expect(await (await istek("/api/durum")).json()).toMatchObject({ sira: { calisan: `taslak:${AD}` } });
      const yanit = await istek(DURDUR, { method: "POST", headers: { "X-Arayuz": "1" } });
      expect(yanit.status).toBe(200);
      expect(await yanit.json()).toEqual(kayit);
      expect(iptal).toBe(true);
      await sira.bosalt();
      expect(await durum()).toEqual(oncekiDurum);
      expect(fs.readFileSync(sonucYolu)).toEqual(oncekiSonuc);
      expect(fs.readFileSync(isDosyasi)).toEqual(oncekiIs);
      const bos = await istek(DURDUR, { method: "POST", headers: { "X-Arayuz": "1" } });
      expect(bos.status).toBe(409);
      expect(await bos.json()).toEqual({ hata: "durdurulacak çalışan ya da bekleyen bir iş yok" });
    } finally {
      bitir.resolve(0);
    }
  });

  it("sıradaki taslağı motor çalışmadan durdurur", async () => {
    const kayit = hazirla();
    const birak = kapi<void>();
    const onceki = sira.ekle("is:diger", () => birak.promise);
    try {
      expect((await post()).status).toBe(202);
      const yanit = await istek(DURDUR, { method: "POST", headers: { "X-Arayuz": "1" } });
      expect(yanit.status).toBe(200);
      expect(await yanit.json()).toEqual(kayit);
      expect(sira.bekleyenler()).toEqual([]);
    } finally {
      birak.resolve();
      await onceki;
    }
    await sira.bosalt();
    expect(await durum()).toEqual(BOS);
    expect(calistirici).not.toHaveBeenCalled();
    expect(fs.existsSync(sonucYolu)).toBe(false);
  });

  it("beklerken disk yazmaz; sıra gelmeden değişen tabloyu çalıştırmaz", async () => {
    const kayit = hazirla();
    const birak = kapi<void>();
    const onceki = sira.ekle("is:diger", () => birak.promise);
    try {
      expect((await post()).status).toBe(202);
      expect(await durum()).toMatchObject({ durum: "hazirlaniyor" });
      const tekrar = await post();
      expect(tekrar.status).toBe(409);
      expect(await tekrar.json()).toEqual({ hata: "taslak zaten hazırlanıyor", kod: "kullanimda" });
      expect(fs.existsSync(sonucYolu)).toBe(false);
      expect(sira.bekleyenler()).toEqual([`taslak:${AD}`]);
      tabloYaz({ ...TABLO, cekimler: [{ kaynak: "A", bas: 0, son: 2 }] });
    } finally {
      birak.resolve();
      await onceki;
    }
    await sira.bosalt();
    expect(calistirici).not.toHaveBeenCalled();
    expect(await durum()).toMatchObject({ durum: "hata", cekimler_sha: kayit.cekimler_sha });
    expect(JSON.parse(fs.readFileSync(sonucYolu, "utf8"))).toMatchObject({ hata: "tablo değişti" });
  });

  it("sıra gelene kadar kilitlenirse motoru çalıştırmadan hata kaydeder", async () => {
    hazirla();
    const birak = kapi<void>();
    const onceki = sira.ekle("is:diger", () => birak.promise);
    try {
      expect((await post()).status).toBe(202);
      butunluk.kilitle("test");
      expect(fs.existsSync(sonucYolu)).toBe(false);
    } finally {
      birak.resolve();
      await onceki;
    }
    await sira.bosalt();
    expect(calistirici).not.toHaveBeenCalled();
    expect(await durum()).toMatchObject({ durum: "hata" });
  });

  it("sıra gelene kadar iş kurcalanırsa motoru çalıştırmadan hata kaydeder", async () => {
    const kayit = hazirla();
    const birak = kapi<void>();
    const onceki = sira.ekle("is:diger", () => birak.promise);
    try {
      expect((await post()).status).toBe(202);
      isYaz(k, AD, { ...kayit, kurcalandi: true });
    } finally {
      birak.resolve();
      await onceki;
    }
    await sira.bosalt();
    expect(calistirici).not.toHaveBeenCalled();
    expect(await durum()).toMatchObject({ durum: "hata", hata: "iş kurcalandı; konuyu yeniden seç" });
  });

  it("yeni tablo kaydedilince eski döner; motor hatası eski videoya rağmen hata döner", async () => {
    const kayit = hazirla();
    expect((await post()).status).toBe(202);
    await sira.bosalt();
    const yeniSha = tabloYaz({ ...TABLO, cekimler: [{ kaynak: "A", bas: 0, son: 2 }] });
    isYaz(k, AD, { ...kayit, cekimler_sha: yeniSha });
    expect(await durum()).toMatchObject({ durum: "eski", cekimler_sha: kayit.cekimler_sha });
    motorKancasi = () => 1;
    expect((await post()).status).toBe(202);
    await sira.bosalt();
    expect(await durum()).toEqual({ durum: "hata", cekimler_sha: yeniSha, uretim: expect.any(String), sure_ms: expect.any(Number), genislik: null, yukseklik: null,
      hata: "motor komutu başarısız: taslak (çıkış 1)" });
    isYaz(k, AD, kayit);
    const eski = await durum();
    expect(eski).toMatchObject({ durum: "eski", cekimler_sha: yeniSha });
    expect(eski).not.toHaveProperty("hata");
  });

  it("çıktının ölçülen boyutunu kullanır; ölçülemeyen boyutu null döner", async () => {
    hazirla();
    olc = () => ({ w: 480, h: 854, sure: 1 });
    expect((await post()).status).toBe(202);
    await sira.bosalt();
    expect(await durum()).toMatchObject({ durum: "hazir", genislik: 480, yukseklik: 854 });
    olc = () => { throw new Error("boyut ölçülemedi"); };
    expect((await post()).status).toBe(202);
    await sira.bosalt();
    expect(await durum()).toMatchObject({ durum: "hazir", genislik: null, yukseklik: null });
  });

  it("paketli işte bile videoyu iş dizininden sunar; Range ve bağ denetimlerini uygular", async () => {
    hazirla();
    expect((await istek(MEDYA)).status).toBe(404);
    yaz(video, "taslak-video");
    const tam = await istek(MEDYA);
    expect(tam.status).toBe(200);
    expect(tam.headers.get("content-type")).toBe("video/mp4");
    expect(await tam.text()).toBe("taslak-video");
    const parca = await istek(MEDYA, { headers: { Range: "bytes=0-5" } });
    expect(parca.status).toBe(206);
    expect(await parca.text()).toBe("taslak");
    const paket = "2026-11-26-baska";
    yaz(path.join(k.inceleme, paket, "baska.mp4"), "paket-video");
    yaz(path.join(k.inceleme, paket, "cikti", "baska-taslak.mp4"), "paket-taslak");
    const paketVideo = await istek(`/api/paket/${paket}/medya/video`);
    expect(paketVideo.status).toBe(200);
    expect(await paketVideo.text()).toBe("paket-video");
    const paketTaslak = await istek(`/api/paket/${paket}/medya/taslak`);
    expect(paketTaslak.status).toBe(404);
    expect(await paketTaslak.json()).toEqual({ hata: "medya bulunamadı" });

    const disVideo = path.join(kok, path.basename(video));
    yaz(disVideo, "dış");
    fs.unlinkSync(video);
    fs.symlinkSync(disVideo, video);
    expect((await istek(MEDYA)).status).toBe(422);
    fs.unlinkSync(video);
    fs.linkSync(disVideo, video);
    expect((await istek(MEDYA)).status).toBe(422);
    fs.rmSync(path.dirname(video), { recursive: true });
    fs.symlinkSync(kok, path.dirname(video));
    expect((await istek(MEDYA)).status).toBe(422);
  });

  it("oturumu, POST başlığını, boş JSON nesnesini ve kilidi denetler", async () => {
    hazirla();
    expect((await post("{}", { Cookie: "" })).status).toBe(403);
    expect((await istek(TASLAK, { headers: { Cookie: "" } })).status).toBe(403);
    expect((await post("{}", { "X-Arayuz": "0" })).status).toBe(403);
    for (const govde of [null, "[]", '{"fazla":true}']) expect((await post(govde)).status).toBe(400);
    expect((await post("{}", { "Content-Type": "text/plain" })).status).toBe(400);
    butunluk.kilitle("test");
    expect((await post()).status).toBe(423);
    expect(await durum()).toEqual(BOS);
    expect(calistirici).not.toHaveBeenCalled();
  });

  it("taslak önizleme ve aynı konu çoklu üretim yeteneklerini bildirir", async () => {
    const yanit = await istek("/api/yetenekler");
    expect(yanit.status).toBe(200);
    expect(await yanit.json()).toMatchObject({ ozellikler: expect.arrayContaining(["taslak_onizleme", "ayni_konu_coklu", "uygulamadan_yukle"]) });
  });

  it("motorda 10 dakika boşta, 30 dakika mutlak sınır uygular", async () => {
    const sureler: number[] = [];
    const motor = new Motor(k, calistirici, {}, undefined, {
      zamanci: (_islem, ms) => {
        sureler.push(ms);
        return () => undefined;
      },
    });
    await motor.taslak(AD);
    expect(sureler).toEqual([30 * 60_000, 10 * 60_000]);
  });
});
