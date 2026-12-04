import { createHash } from "node:crypto";
import fs from "node:fs";
import { createServer, Server, type IncomingMessage, type ServerResponse } from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kesitKanaliYaz, KESIT } from "./yardimci/kanal.js";
import { uygulamaKur, type Uygulama, type UygulamaOrtami } from "../src/ana.js";
import { isYaz } from "../src/durum.js";
import { IsKaydiSemasi } from "../src/tipler.js";
import { anahtarZinciri } from "../src/youtube/anahtar-zinciri.js";
import { SirHatasi } from "../src/sir-araci.js";
import { Google, YoutubeApi } from "../src/youtube/api.js";
import { YoutubeKota } from "../src/youtube/kota.js";
import { yumusat } from "../src/youtube/hata.js";

const AYAR = JSON.parse(fs.readFileSync(new URL("../../ayar.json", import.meta.url), "utf8"));
const IS = IsKaydiSemasi.parse(JSON.parse(fs.readFileSync(new URL("../ornekler/v3/is.json", import.meta.url), "utf8")).kayit);
const KANAL = "UC0000000000000000000000";
const VIDEO = "Abc_012-xYz";
const PAKET = "2026-12-02-ornek";
const KIMLIK = "test-client.apps.googleusercontent.com";
const SIR = "test-client-secret-never-return";
const ERISIM = "test-access-token-never-return";
const YENI = "test-new-access-token-never-return";
const YENILEME = "test-refresh-token-never-return";
const KOD = "test-authorization-code-never-return";
const VIDEO_BAYTLARI = Buffer.from("0123456789abcdef");
const SIRLAR = [SIR, ERISIM, YENI, YENILEME, KOD];

async function dinle(sunucu: ReturnType<typeof createServer>): Promise<number> {
  await new Promise<void>((coz, red) => {
    sunucu.once("error", red);
    sunucu.listen(0, "127.0.0.1", coz);
  });
  const adres = sunucu.address();
  if (adres === null || typeof adres === "string") throw new Error("sahte sunucu portu yok");
  return adres.port;
}

const portAcik = await (async () => {
  const sunucu = createServer();
  try {
    await dinle(sunucu);
    return true;
  } catch (hata) {
    if ((hata as NodeJS.ErrnoException).code === "EPERM" || (hata as NodeJS.ErrnoException).code === "EACCES") return false;
    throw hata;
  } finally {
    sunucu.close();
  }
})();

let kok: string;
let kayitYolu: string;
let u: Uygulama;
let olayAboneligi: (() => void) | undefined;
let cerez: string;
let env: Record<string, string>;
let gorunen: string[];
let gizliler: string[];

function istemci(girdi = { installed: { client_id: KIMLIK, client_secret: SIR } }) {
  return { istemci_json: JSON.stringify(girdi) };
}

function baslat(ek: Omit<Partial<UygulamaOrtami>, "ajan"> = {}) {
  u = uygulamaKur({ env, diskBosGb: () => 12, ...ek, ajan: { calistir: vi.fn().mockRejectedValue(new Error("ajan çağrılmamalı")) } });
  cerez = u.oturum.degistir(u.oturum.tekKullanimlik)!;
  olayAboneligi?.();
  olayAboneligi = u.yayin.abone("is:ornek", (olay) => gorunen.push(JSON.stringify(olay)));
}

async function istek(yol: string, govde?: unknown, baslik: Record<string, string> = {}) {
  const r = await u.app.request(`http://127.0.0.1:${u.port}${yol}`, {
    method: govde === undefined ? "GET" : "POST",
    headers: { Host: `127.0.0.1:${u.port}`, Cookie: `arayuz_oturum=${cerez}`, "X-Arayuz": "1", "Content-Type": "application/json", ...baslik },
    body: govde === undefined ? undefined : JSON.stringify(govde),
  });
  const metin = await r.text();
  gorunen.push(metin);
  return { durum: r.status, govde: JSON.parse(metin) };
}

function isHazirla(ek: Partial<typeof IS> = {}, gecti = true, kapak = false) {
  const paket = path.join(u.k.inceleme, PAKET);
  fs.mkdirSync(paket, { recursive: true });
  fs.writeFileSync(path.join(paket, "ornek.mp4"), VIDEO_BAYTLARI);
  fs.writeFileSync(path.join(paket, "KONTROL.md"), `| Madde | Sonuç | Ayrıntı |\n| --- | --- | --- |\n| Ses | ${gecti ? "EVET" : "HAYIR"} | ölçüm |\n`);
  fs.writeFileSync(path.join(paket, "YAYIN.md"), "## Başlık önerileri\n1. Paket başlığı\n2. Kullanılmayan\n\n## Açıklama taslağı\n```\nPaket açıklaması\n```\n\n## Sabit yorum önerisi\n```\nYorum\n```\n");
  isYaz(u.k, "ornek", { ...IS, paket, olusturma: "2026-11-30T11:12:13.000Z", ...ek });
  if (kapak) {
    fs.mkdirSync(path.join(paket, "kapak"));
    fs.writeFileSync(path.join(paket, "kapak", "kapak-2.jpg"), "jpeg");
    fs.writeFileSync(path.join(u.k.isler, "ornek", "paket.json"), JSON.stringify({
      secim: { baslik: "Seçili başlık", aciklama: "Seçili açıklama", hashtag: ["#oyun"], kapak: 2 },
    }));
  }
}

async function kanaliHazirla() {
  const depo = anahtarZinciri(env);
  await depo.yaz("istemci", JSON.stringify({ client_id: KIMLIK, client_secret: SIR, kanallar: [KANAL] }));
  await depo.yaz(`kanal:${KANAL}`, JSON.stringify({
    kanal_kimligi: KANAL, baslik: "Örnek kanal", etiket: "@ornek_kanal", client_id: KIMLIK, refresh_token: YENILEME,
  }));
}

beforeEach(() => {
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "youtube-b10-")));
  kayitYolu = path.join(kok, "yuklemeler.jsonl");
  env = { MOTOR_DEPO: kok, HOME: kok, ARAYUZ_TEST: "1", ANAHTAR_ZINCIRI: "bellek", MOTOR_YUKLEME_KAYDI: kayitYolu };
  fs.writeFileSync(path.join(kok, "ayar.json"), JSON.stringify(AYAR));
  kesitKanaliYaz(kok);
  gorunen = [];
  gizliler = [...SIRLAR];
  for (const yontem of ["log", "info", "debug", "warn", "error", "dir", "trace", "table", "assert"] as const) {
    vi.spyOn(console, yontem).mockImplementation((...degerler: unknown[]) => { gorunen.push(degerler.map(String).join(" ")); });
  }
});

afterEach(async () => {
  await u?.kapat();
  olayAboneligi?.();
  olayAboneligi = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  fs.rmSync(kok, { recursive: true, force: true });
  for (const sir of gizliler) expect(gorunen.join("\n")).not.toContain(sir);
});

describe("YouTube yerel API", () => {
  it("oturum, X-Arayuz, strict JSON, istemci doğrulaması ve 423", async () => {
    baslat();
    expect((await istek("/api/youtube", undefined, { Cookie: "" })).durum).toBe(403);
    expect((await istek("/api/youtube/istemci", istemci(), { "X-Arayuz": "" })).durum).toBe(403);
    for (const veri of [{ istemci_json: "{" }, { istemci_json: "{}" }, { istemci_json: JSON.stringify({ web: { client_id: KIMLIK, client_secret: SIR } }) }, { ...istemci(), baska: true }]) {
      expect((await istek("/api/youtube/istemci", veri)).durum).toBe(400);
    }
    expect(await istek("/api/youtube/istemci", istemci())).toEqual({ durum: 200, govde: { istemci_var: true } });
    expect((await istek("/api/youtube")).govde).toEqual({ istemci_var: true, kanallar: [], kota: { gunluk: 10000, yukleme_maliyeti: 1600, bugun_harcanan_tahmini: 0 } });
    u.butunluk.kilitle("test");
    expect((await istek("/api/youtube/bagla", {})).durum).toBe(423);
    expect((await istek("/api/is/ornek/yukle", { onay: "ornek" })).durum).toBe(423);
    expect((await istek("/api/youtube/bagla")).govde).toEqual({ durum: "yok", hata: null });
  });

  it("bekleyen bağlama yokken iptal yinelenebilir ve yalnız boş JSON kabul eder", async () => {
    baslat();
    const yol = "/api/youtube/bagla/iptal";
    expect((await istek(yol, { fazladan: true })).durum).toBe(400);
    for (const _istek of [1, 2]) expect(await istek(yol, {})).toEqual({ durum: 200, govde: { durum: "yok" } });
    expect((await istek("/api/youtube/bagla")).govde).toEqual({ durum: "yok", hata: null });
  });

  it("görünürlük, yayın zamanı, yanlış onay, bitmemiş iş ve düşen raporu reddeder", async () => {
    baslat();
    isHazirla({ asama: "uretim", durum: "durduruldu" });
    expect((await istek("/api/is/ornek/yukle", { onay: "ornek", privacyStatus: "public" })).durum).toBe(400);
    expect((await istek("/api/is/ornek/yukle", { onay: "ornek", publishAt: "2026-12-10" })).durum).toBe(400);
    expect(await istek("/api/is/ornek/yukle", { onay: "baska" })).toMatchObject({ durum: 400, govde: { kod: "onay_tutmadi" } });
    expect(await istek("/api/is/ornek/yukle", { onay: "ornek" })).toMatchObject({ durum: 409, govde: { kod: "is_bitmedi" } });
    isHazirla({}, false);
    expect(await istek("/api/is/ornek/yukle", { onay: "ornek" })).toMatchObject({ durum: 409, govde: { kod: "is_bitmedi" } });
    fs.rmSync(path.join(u.k.inceleme, PAKET), { recursive: true });
    expect(await istek("/api/is/ornek/yukle", { onay: "ornek" })).toMatchObject({ durum: 409, govde: { kod: "is_bitmedi" } });
  });

  it("testte eksik veya uzak Google adresi fetch çağrısından önce reddedilir", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    baslat();
    await istek("/api/youtube/istemci", istemci());
    expect(await istek("/api/youtube/bagla", {})).toMatchObject({ durum: 503, govde: { kod: "ag_hatasi" } });
    expect(() => new Google({ ARAYUZ_TEST: "1", GOOGLE_JETON_URL: "https://oauth2.googleapis.com/token" }).adres("GOOGLE_JETON_URL")).toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("testte gerçek Anahtar Zinciri seçilemez", async () => {
    const depo = anahtarZinciri({ ARAYUZ_TEST: "1", ANAHTAR_ZINCIRI: "gercek" });
    await depo.yaz("istemci", SIR);
    await expect(depo.oku("istemci")).resolves.toBe(SIR);
    await depo.sil("istemci");
    await expect(depo.oku("istemci")).resolves.toBeNull();
  });

  it("aracı yoksa YouTube 503 verir; erişim ve zaman aşımı sır sızdırmadan ayrılır", async () => {
    const eski = process.env.ARAYUZ_TEST;
    delete process.env.ARAYUZ_TEST;
    try {
      delete env.ARAYUZ_TEST;
      delete env.ANAHTAR_ZINCIRI;
      baslat();
      expect(await istek("/api/youtube")).toMatchObject({ durum: 503, govde: {
        kod: "sir_araci_yok", hata: "Sır aracısı yok; Shorts Stüdyo uygulamasından aç.",
      } });
      const depo = { oku: vi.fn(), yaz: vi.fn().mockResolvedValue(undefined), sil: vi.fn().mockResolvedValue(undefined) };
      const zincir = anahtarZinciri(env, depo);
      for (const kod of ["araci_yok", "erisim_reddedildi", "araci_zaman_asimi"] as const) {
        depo.oku.mockRejectedValueOnce(Object.assign(new SirHatasi(kod), { message: "GIZLI-DEGER-123" }));
        await expect(zincir.oku("istemci")).rejects.toMatchObject({
          kod: kod === "araci_yok" ? "sir_araci_yok" : "anahtar_zinciri", durum: kod === "araci_yok" ? 503 : 500,
        });
      }
      depo.oku.mockResolvedValueOnce(null);
      await expect(zincir.oku("istemci")).resolves.toBeNull();
      await zincir.yaz(`kanal:${KANAL}`, "düz UTF-8\n");
      expect(depo.yaz).toHaveBeenCalledWith(`youtube:kanal:${KANAL}`, "düz UTF-8\n");
      await zincir.sil(`kanal:${KANAL}`);
      expect(depo.sil).toHaveBeenCalledWith(`youtube:kanal:${KANAL}`);
    } finally {
      if (eski !== undefined) process.env.ARAYUZ_TEST = eski;
    }
  });

  it("kota koşu boyunca bellekte kalır, yazılır, açılışta okunur ve Pasifik gece yarısında sıfırlanır", async () => {
    baslat();
    let saat = new Date("2026-12-02T07:59:59Z");
    const kota = new YoutubeKota(u.k.isler, u.sira, () => saat);
    let bitir!: () => void;
    const kosu = u.sira.ekle("test-kosu", () => new Promise<void>((coz) => { bitir = coz; }));
    await Promise.resolve();
    const dosya = path.join(u.k.isler, ".arayuz-youtube.json");
    try {
      kota.harcananEkle(1600);
      expect(kota.bugun()).toBe(1600);
      expect(fs.existsSync(dosya)).toBe(false);
    } finally {
      bitir();
      await kosu;
      await u.sira.bosalt();
    }
    expect(JSON.parse(fs.readFileSync(dosya, "utf8"))).toEqual({ gun: "2026-12-01", harcanan: 1600 });
    const yeniden = new YoutubeKota(u.k.isler, u.sira, () => saat);
    expect(yeniden.bugun()).toBe(1600);
    saat = new Date("2026-12-02T08:00:00Z");
    expect(yeniden.bugun()).toBe(0);
  });

  it("YouTube hata iletisinde bilinen sırları ve jeton biçimini süzer", () => {
    expect(yumusat("Başlık geçersiz", [SIR])).toBe("Başlık geçersiz");
    expect(yumusat(`geçersiz: ${SIR}`, [SIR])).toBeNull();
    expect(yumusat("Bearer ya29.bilinmeyen-jeton", [])).toBeNull();
  });

  it("başarı kaydı, eşzamanlı istek, 401 yenileme ve yeniden yükleme soketsiz uçlarda çalışır", async () => {
    Object.assign(env, {
      GOOGLE_JETON_URL: "http://127.0.0.1:12345/token",
      YOUTUBE_YUKLEME_URL: "http://127.0.0.1:12345/upload",
    });
    baslat();
    isHazirla();
    await kanaliHazirla();
    const dosyaSonu = () => fs.readFileSync(kayitYolu, "utf8").trim().split("\n");
    fs.writeFileSync(kayitYolu, "bozuk satır");
    let jetonIstekleri = 0;
    let aktarimiBitir!: () => void;
    const aktarimBekle = new Promise<void>((coz) => { aktarimiBitir = coz; });
    const fetch = vi.fn(async (url: URL, g: RequestInit) => {
      if (url.pathname === "/token") {
        const form = new URLSearchParams(String(g.body));
        expect(form.get("refresh_token")).toBe(YENILEME);
        expect(form.get("client_secret")).toBe(SIR);
        return Response.json({ access_token: jetonIstekleri++ === 0 ? ERISIM : YENI });
      }
      const baslik = new Headers(g.headers);
      if (url.pathname === "/upload/videos") {
        expect(JSON.parse(String(g.body)).status.privacyStatus).toBe("private");
        return new Response(null, { headers: { location: "http://127.0.0.1:12345/session" } });
      }
      const baytlar: Uint8Array[] = [];
      for await (const parca of g.body as unknown as AsyncIterable<Uint8Array>) baytlar.push(parca);
      expect(Buffer.concat(baytlar)).toEqual(VIDEO_BAYTLARI);
      if (baslik.get("authorization") === `Bearer ${ERISIM}`) return new Response(null, { status: 401 });
      expect(baslik.get("authorization")).toBe(`Bearer ${YENI}`);
      await aktarimBekle;
      return Response.json({ id: VIDEO });
    });
    vi.stubGlobal("fetch", fetch);
    let kosuyuBitir!: () => void;
    const kosu = u.sira.ekle("test-kosu", () => new Promise<void>((coz) => { kosuyuBitir = coz; }));
    try {
      await yukle();
      await vi.waitFor(async () => expect((await yuklemeDurumu()).govde.durum).toBe("isleniyor"));
      expect(await istek("/api/is/ornek/yukle", { onay: "ornek", yeniden: true })).toMatchObject({ durum: 409, govde: { kod: "kullanimda" } });
      aktarimiBitir();
      await vi.waitFor(async () => expect((await yuklemeDurumu()).govde).toMatchObject({ durum: "isleniyor", yukleme: { video_id: VIDEO } }));
      expect(dosyaSonu()).toEqual(["bozuk satır"]);
    } finally {
      aktarimiBitir();
      kosuyuBitir();
      await kosu;
    }
    await vi.waitFor(async () => expect((await yuklemeDurumu()).govde.durum).toBe("bitti"));
    expect(jetonIstekleri).toBe(2);
    expect(dosyaSonu()[0]).toBe("bozuk satır");
    const satir = JSON.parse(dosyaSonu()[1]!);
    expect(satir).toMatchObject({ paket: PAKET, video_id: VIDEO, gorunurluk: "gizli", kanal: "@ornek_kanal" });
    expect(JSON.parse(fs.readFileSync(path.join(u.k.isler, ".arayuz-youtube.json"), "utf8"))).toEqual({
      gun: expect.any(String), harcanan: 1600, yuklenenler: { [PAKET]: { video_id: VIDEO, zaman: satir.zaman } },
    });
    expect(await istek("/api/is/ornek/yukle", { onay: "ornek" })).toMatchObject({ durum: 409, govde: { kod: "zaten_yuklendi" } });
    expect((await istek("/api/is/ornek/yukle", { onay: "ornek", yeniden: true })).durum).toBe(202);
    await vi.waitFor(async () => expect((await yuklemeDurumu()).govde.durum).toBe("bitti"));
    expect(dosyaSonu()).toHaveLength(3);
  });

  it("Gizli yükleme bekleyen yayın seçimini ve kanalın yayın ayarlarını kullanır", async () => {
    const taban = "http://127.0.0.1:12345";
    Object.assign(env, { GOOGLE_JETON_URL: taban + "/token", YOUTUBE_YUKLEME_URL: taban + "/upload" });
    kesitKanaliYaz(kok, { dil: "tr", diller: ["tr"],
      yayin: { ...KESIT.yayin, kategori: "24", cocuklara_ozel: true, youtube_kanal_kimligi: KANAL } });
    baslat();
    isHazirla();
    await kanaliHazirla();
    const metadata = vi.fn();
    vi.stubGlobal("fetch", async (url: URL, g: RequestInit) => {
      if (url.pathname === "/token") return Response.json({ access_token: ERISIM });
      if (url.pathname === "/upload/videos") {
        metadata(JSON.parse(String(g.body)));
        return new Response(null, { headers: { location: taban + "/session" } });
      }
      for await (const _ of g.body as unknown as AsyncIterable<Uint8Array>) { /* video akışını tüket */ }
      return Response.json({ id: VIDEO });
    });
    let coz!: () => void;
    const engel = new Promise<void>((resolve) => { coz = resolve; });
    const calisan = u.sira.ekle("is:baska", () => engel);
    try {
      const secim = { baslik: "Yeni başlık", aciklama: "Yeni açıklama", hashtag: ["#Yeni"] };
      expect(await istek("/api/is/ornek/yayin/secim", secim)).toMatchObject({ durum: 200, govde: secim });
      expect(fs.existsSync(path.join(u.k.isler, "ornek", "yayin-secim.json"))).toBe(false);
      expect((await istek("/api/is/ornek/yukle", { onay: "ornek", kanal_kimligi: "UC" + "j".repeat(22) })).durum).toBe(400);
      expect(metadata).not.toHaveBeenCalled();
      await yukle();
      await vi.waitFor(() => expect(metadata).toHaveBeenCalledWith(expect.objectContaining({
        snippet: expect.objectContaining({ title: secim.baslik, description: secim.aciklama, tags: ["Yeni"],
          categoryId: "24", defaultLanguage: "tr", defaultAudioLanguage: "tr" }),
        status: expect.objectContaining({ privacyStatus: "private", selfDeclaredMadeForKids: true }),
      })));
    } finally {
      coz();
      await calisan;
    }
    await vi.waitFor(async () => expect((await yuklemeDurumu()).govde.durum).toBe("bitti"));
    expect(gorunen.join("\n")).not.toContain("Seçili kapak uygulanamadı");
  });

  it("YAYIN.md ve klip künyesi yoksa yüklemeyi başlatmaz", async () => {
    baslat();
    isHazirla();
    await kanaliHazirla();
    fs.unlinkSync(path.join(u.k.inceleme, PAKET, "YAYIN.md"));
    fs.writeFileSync(path.join(u.k.isler, "ornek", "yayin-secim.json"), JSON.stringify({
      baslik: "Başlık", aciklama: "Açıklama", hashtag: [], kapak: 1,
    }));
    const getir = vi.fn();
    vi.stubGlobal("fetch", getir);
    expect(await istek("/api/is/ornek/yukle", { onay: "ornek" })).toMatchObject({ durum: 409, govde: { kod: "kunye_yok" } });
    expect(getir).not.toHaveBeenCalled();
  });

  it("§4.18 kaydı yazılamazsa yükleme uyarıyla biter ve sunucu yeniden açılınca kopya engellenir", async () => {
    const dizin = path.join(kok, "salt-okunur");
    fs.mkdirSync(dizin, { mode: 0o500 });
    kayitYolu = path.join(dizin, "yuklemeler.jsonl");
    Object.assign(env, {
      MOTOR_YUKLEME_KAYDI: kayitYolu,
      GOOGLE_JETON_URL: "http://127.0.0.1:12345/token",
      YOUTUBE_YUKLEME_URL: "http://127.0.0.1:12345/upload",
    });
    let saat = new Date("2026-12-02T07:59:59Z");
    const secenekler = { saat: () => saat };
    baslat(secenekler);
    isHazirla();
    await kanaliHazirla();

    const ac = fs.openSync;
    const acma = process.getuid?.() === 0 ? vi.spyOn(fs, "openSync").mockImplementation((...g) => {
      if (g[0] === kayitYolu && typeof g[1] === "number" && (g[1] & fs.constants.O_CREAT) !== 0) throw new Error("EACCES");
      return ac(...g);
    }) : undefined;
    const fetch = vi.fn(async (url: URL) => {
      if (url.pathname === "/token") return Response.json({ access_token: ERISIM });
      if (url.pathname === "/upload/videos") return new Response(null, { headers: { location: "http://127.0.0.1:12345/session" } });
      expect(url.pathname).toBe("/session");
      return Response.json({ id: VIDEO });
    });
    vi.stubGlobal("fetch", fetch);
    const ileti = `Video Gizli yüklendi (kimlik ${VIDEO}) ama yükleme kaydı yazılamadı`;
    const olaylar: { tur: string; ileti: string }[] = [];
    const ayril = u.yayin.abone("is:ornek", ({ tur, ileti }) => olaylar.push({ tur, ileti }));
    try {
      await yukle();
      await vi.waitFor(async () => expect((await yuklemeDurumu()).govde).toMatchObject({
        durum: "bitti", yuzde: 100, hata: { kod: "kayit_yazilamadi", ileti }, yukleme: { video_id: VIDEO },
      }));
      expect(olaylar).toContainEqual({ tur: "durum", ileti });
      expect(fs.existsSync(kayitYolu)).toBe(false);

      await u.kapat();
      saat = new Date("2026-12-02T08:00:00Z");
      baslat(secenekler);
      const sayi = fetch.mock.calls.length;
      expect(await istek("/api/is/ornek/yukle", { onay: "ornek" })).toMatchObject({ durum: 409, govde: { kod: "zaten_yuklendi" } });
      expect(fetch).toHaveBeenCalledTimes(sayi);
    } finally {
      ayril();
      acma?.mockRestore();
      fs.chmodSync(dizin, 0o700);
    }

    expect((await istek("/api/is/ornek/yukle", { onay: "ornek", yeniden: true })).durum).toBe(202);
    await vi.waitFor(async () => expect((await yuklemeDurumu()).govde).toMatchObject({ durum: "bitti", hata: null }));
    expect(fetch.mock.calls.filter(([url]) => url.pathname === "/session")).toHaveLength(2);
    expect(JSON.parse(fs.readFileSync(kayitYolu, "utf8"))).toMatchObject({ paket: PAKET, video_id: VIDEO });
  });

  it("fetch akışı dosyayı aktarır, 308 sorgusuyla doğrulanmış bayttan devam eder", async () => {
    const dosya = path.join(kok, "video.mp4");
    fs.writeFileSync(dosya, VIDEO_BAYTLARI);
    const kaynak = await fs.promises.open(dosya, "r");
    const fetch = vi.fn(async (_url: string | URL, g: RequestInit & { duplex?: "half" }) => {
      const baslik = new Headers(g.headers);
      if (g.method === "POST") {
        expect(JSON.parse(String(g.body)).status).toEqual({ privacyStatus: "private", selfDeclaredMadeForKids: false, embeddable: true });
        return new Response(null, { headers: { location: "http://127.0.0.1:12345/session" } });
      }
      const aralik = baslik.get("content-range");
      if (aralik === "bytes */16") return new Response(null, { status: 308, headers: { range: "bytes=0-5" } });
      const baytlar: Uint8Array[] = [];
      for await (const parca of g.body as unknown as AsyncIterable<Uint8Array>) baytlar.push(parca);
      if (aralik === "bytes 0-15/16") {
        expect(Buffer.concat(baytlar)).toEqual(VIDEO_BAYTLARI);
        return new Response(null, { status: 503 });
      }
      expect(aralik).toBe("bytes 6-15/16");
      expect(Buffer.concat(baytlar)).toEqual(VIDEO_BAYTLARI.subarray(6));
      return Response.json({ id: VIDEO });
    });
    vi.stubGlobal("fetch", fetch);
    try {
      const api = new YoutubeApi(new Google({ ARAYUZ_TEST: "1", YOUTUBE_YUKLEME_URL: "http://127.0.0.1:12345/upload" }));
      const sonuc = await api.videoYukle({
        dosya: kaynak, boyut: VIDEO_BAYTLARI.length, baslik: "Başlık", aciklama: "", etiketler: [],
        ayar: { kategori: "20", cocuklara_ozel: false, dil: "en" },
        istek: (url, init) => fetch(url, init()), ilerleme: () => {}, gonderildi: () => {}, sinyal: new AbortController().signal,
      });
      expect(sonuc).toBe(VIDEO);
      expect(fetch).toHaveBeenCalledTimes(4);
    } finally {
      await kaynak.close();
    }
  });
});

describe("YouTube bağlama iptali (soketsiz)", () => {
  let dinleyiciler: { sunucu: Server; kapat: ReturnType<typeof vi.spyOn> }[];
  let getir: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    dinleyiciler = [];
    vi.spyOn(Server.prototype, "listen").mockImplementation(function (this: Server, ...argumanlar: unknown[]) {
      vi.spyOn(this, "address").mockReturnValue({ address: "127.0.0.1", family: "IPv4", port: 4321 });
      dinleyiciler.push({ sunucu: this, kapat: vi.spyOn(this, "close") });
      queueMicrotask(argumanlar.at(-1) as () => void);
      return this;
    });
    getir = vi.fn().mockRejectedValue(new Error("Google çağrılmamalı"));
    vi.stubGlobal("fetch", getir);
    Object.assign(env, {
      GOOGLE_YETKI_URL: "http://127.0.0.1:4322/authorize", GOOGLE_JETON_URL: "http://127.0.0.1:4322/token",
      YOUTUBE_API_URL: "http://127.0.0.1:4322/v3",
    });
    baslat();
    expect((await istek("/api/youtube/istemci", istemci())).durum).toBe(200);
  });

  async function baglamaBaslat() {
    const yanit = await istek("/api/youtube/bagla", {});
    expect(yanit.durum).toBe(200);
    return new URL(yanit.govde.yetki_url).searchParams;
  }

  function donus(sunucu: Server, yetki: URLSearchParams) {
    const url = new URL(yetki.get("redirect_uri")!);
    url.searchParams.set("state", yetki.get("state")!);
    url.searchParams.set("code", KOD);
    const writeHead = vi.fn().mockReturnThis();
    sunucu.emit("request", { method: "GET", url: url.pathname + url.search, headers: { host: url.host } }, { writeHead, end: vi.fn() });
    return writeHead.mock.calls[0]?.[0];
  }

  it("iptal dinleyiciyi kapatır ve sırada kalmış eski dönüşü reddeder", async () => {
    const eski = await baglamaBaslat();
    expect(await istek("/api/youtube/bagla/iptal", {})).toEqual({ durum: 200, govde: { durum: "yok" } });
    expect(dinleyiciler[0]!.kapat).toHaveBeenCalled();
    expect(donus(dinleyiciler[0]!.sunucu, eski)).toBe(404);
    expect((await istek("/api/youtube/bagla")).govde).toEqual({ durum: "yok", hata: null });
    expect(getir).not.toHaveBeenCalled();
  });

  it("ikinci bağla ilkini geçersiz kılar; aynı portta eski state de reddedilir", async () => {
    const eski = await baglamaBaslat();
    const yeni = await baglamaBaslat();
    expect(dinleyiciler[0]!.kapat).toHaveBeenCalled();
    expect(yeni.get("state")).not.toBe(eski.get("state"));
    expect(yeni.get("code_challenge")).not.toBe(eski.get("code_challenge"));
    expect(donus(dinleyiciler[0]!.sunucu, eski)).toBe(404);
    expect(donus(dinleyiciler[1]!.sunucu, eski)).toBe(400);
    expect((await istek("/api/youtube/bagla")).govde).toEqual({ durum: "bekliyor", hata: null });
    expect(getir).not.toHaveBeenCalled();
    getir.mockResolvedValueOnce(Response.json({ access_token: ERISIM, refresh_token: YENILEME }))
      .mockResolvedValueOnce(Response.json({ items: [{ id: KANAL, snippet: { title: "Örnek kanal", customUrl: "@ornek_kanal" } }] }));
    expect(donus(dinleyiciler[1]!.sunucu, yeni)).toBe(200);
    await vi.waitFor(async () => expect((await istek("/api/youtube/bagla")).govde).toEqual({ durum: "bitti", hata: null }));
    expect(getir).toHaveBeenCalledTimes(2);
  });
});

type SahteKip = "normal" | "kesinti" | "401" | "kota" | "kapak";
let google: ReturnType<typeof createServer> | undefined;
let kip: SahteKip;
let googleIstekleri: { yol: string; aralik?: string; bayt: Buffer; govde?: unknown }[];
let dogrulayici: string;
let googleHatalari: unknown[];

async function sahteGoogle(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url!, "http://127.0.0.1");
  const parcalar: Buffer[] = [];
  for await (const parca of req) parcalar.push(parca);
  const bayt = Buffer.concat(parcalar);
  const aralik = req.headers["content-range"];
  const kayit: (typeof googleIstekleri)[number] = { yol: url.pathname, aralik, bayt };
  googleIstekleri.push(kayit);
  const json = (veri: unknown, durum = 200) => res.writeHead(durum, { "Content-Type": "application/json" }).end(JSON.stringify(veri));

  if (url.pathname === "/token") {
    const form = new URLSearchParams(bayt.toString());
    expect(form.get("client_secret")).toBe(SIR);
    if (form.get("grant_type") === "refresh_token") {
      expect(form.get("refresh_token")).toBe(YENILEME);
      return json({ access_token: YENI });
    }
    expect(form.get("code")).toBe(KOD);
    dogrulayici = form.get("code_verifier")!;
    gizliler.push(dogrulayici);
    return json({ access_token: ERISIM, refresh_token: YENILEME });
  }
  if (url.pathname === "/revoke") {
    expect(new URLSearchParams(bayt.toString()).get("token")).toBe(YENILEME);
    return json({});
  }
  if (url.pathname === "/v3/channels") {
    expect(url.searchParams.get("mine")).toBe("true");
    if (url.searchParams.get("part") === "status") {
      return json({ items: [{ id: KANAL, status: { longUploadsStatus: "allowed" } }] });
    }
    expect(url.searchParams.get("part")).toBe("snippet");
    expect(req.headers.authorization).toBe(`Bearer ${ERISIM}`);
    return json({ items: [{ id: KANAL, snippet: { title: "Örnek kanal", customUrl: "@ornek_kanal" } }] });
  }
  if (url.pathname === "/upload/videos") {
    expect(url.searchParams.get("uploadType")).toBe("resumable");
    expect(url.searchParams.get("part")).toBe("snippet,status");
    kayit.govde = JSON.parse(bayt.toString());
    if (kip === "kota") {
      return json({ error: { errors: [{ reason: "quotaExceeded" }], message: `echo ${ERISIM} ${YENILEME} ${SIR} ${KOD} ${dogrulayici}` } }, 403);
    }
    return res.writeHead(200, { Location: `http://${req.headers.host}/session` }).end();
  }
  if (url.pathname === "/session") {
    if (kip === "401" && req.headers.authorization === `Bearer ${ERISIM}`) return json({}, 401);
    if (kip === "401") expect(req.headers.authorization).toBe(`Bearer ${YENI}`);
    if (kip === "kesinti") {
      if (aralik === "bytes 0-15/16") {
        expect(bayt).toEqual(VIDEO_BAYTLARI);
        res.destroy();
        return;
      }
      if (aralik === "bytes */16") return res.writeHead(308, { Range: "bytes=0-5" }).end();
      expect(aralik).toBe("bytes 6-15/16");
      expect(bayt).toEqual(VIDEO_BAYTLARI.subarray(6));
    } else {
      expect(aralik).toBe("bytes 0-15/16");
      expect(bayt).toEqual(VIDEO_BAYTLARI);
    }
    return json({ id: VIDEO });
  }
  if (url.pathname === "/v3/videos") {
    expect(url.searchParams.get("part")).toBe("processingDetails");
    expect(url.searchParams.get("id")).toBe(VIDEO);
    return json({ items: [{ processingDetails: { processingStatus: "succeeded" } }] });
  }
  if (url.pathname === "/upload/thumbnails/set") {
    expect(url.searchParams.get("videoId")).toBe(VIDEO);
    expect(bayt.toString()).toBe("jpeg");
    return json({ error: { errors: [{ reason: "forbidden" }], message: ERISIM } }, 403);
  }
  return json({}, 404);
}

async function baglan(yanlisState = false) {
  expect((await istek("/api/youtube/istemci", istemci())).durum).toBe(200);
  const baslangic = await istek("/api/youtube/bagla", {});
  expect(baslangic.durum).toBe(200);
  const url = new URL(baslangic.govde.yetki_url);
  const q = url.searchParams;
  const geri = new URL(q.get("redirect_uri")!);
  expect(geri.hostname).toBe("127.0.0.1");
  expect(q.get("code_challenge_method")).toBe("S256");
  expect(q.get("access_type")).toBe("offline");
  expect(q.get("prompt")).toBe("consent");
  expect(q.get("scope")?.split(" ")).toEqual(["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.readonly"]);
  expect(q.get("state")?.length).toBeGreaterThanOrEqual(32);
  geri.searchParams.set("code", KOD);
  if (yanlisState) {
    geri.searchParams.set("state", "yanlis-state");
    const r = await fetch(geri);
    expect(r.status).toBe(400);
    gorunen.push(await r.text());
    expect((await istek("/api/youtube/bagla")).govde.durum).toBe("bekliyor");
    expect(googleIstekleri).toHaveLength(0);
  }
  geri.searchParams.set("state", q.get("state")!);
  gorunen.push(await (await fetch(geri)).text());
  await vi.waitFor(async () => expect((await istek("/api/youtube/bagla")).govde).toEqual({ durum: "bitti", hata: null }));
  expect(createHash("sha256").update(dogrulayici).digest("base64url")).toBe(q.get("code_challenge"));
  expect((await istek("/api/youtube")).govde.kanallar).toEqual([{ kanal_kimligi: KANAL, baslik: "Örnek kanal", etiket: "@ornek_kanal" }]);
  await expect(fetch(geri)).rejects.toThrow();
}

const yuklemeDurumu = () => istek("/api/is/ornek/yukleme");
async function yukle() {
  const r = await istek("/api/is/ornek/yukle", { onay: "ornek" });
  expect(r.durum).toBe(202);
}

describe.skipIf(!portAcik)("127.0.0.1 üzerinde sahte Google HTTP", () => {
  beforeEach(async () => {
    kip = "normal";
    googleIstekleri = [];
    googleHatalari = [];
    google = createServer((req, res) => {
      void sahteGoogle(req, res).catch((hata: unknown) => {
        googleHatalari.push(hata);
        res.writeHead(500).end();
      });
    });
    const taban = `http://127.0.0.1:${await dinle(google)}`;
    Object.assign(env, {
      GOOGLE_YETKI_URL: `${taban}/authorize`, GOOGLE_JETON_URL: `${taban}/token`, GOOGLE_IPTAL_URL: `${taban}/revoke`,
      YOUTUBE_API_URL: `${taban}/v3`, YOUTUBE_YUKLEME_URL: `${taban}/upload`,
    });
  });

  afterEach(async () => {
    google?.closeAllConnections();
    await new Promise<void>((coz) => google?.close(() => coz()));
    expect(googleHatalari).toEqual([]);
  });

  it("PKCE S256, yanlış state, tek kullanım, saklama ve onaylı iptal", async () => {
    baslat();
    await baglan(true);
    const depo = anahtarZinciri(env);
    await expect(depo.oku(`kanal:${KANAL}`)).resolves.toContain(YENILEME);
    await u.kapat();
    baslat();
    expect((await istek("/api/youtube")).govde.kanallar).toHaveLength(1);
    const yol = `/api/youtube/kanal/${KANAL}/kaldir`;
    expect(await istek(yol, { onay: "yanlis" })).toMatchObject({ durum: 400, govde: { kod: "onay_tutmadi" } });
    expect((await istek(yol, { onay: KANAL })).durum).toBe(200);
    expect(googleIstekleri.filter(({ yol }) => yol === "/revoke")).toHaveLength(1);
    await expect(depo.oku(`kanal:${KANAL}`)).resolves.toBeNull();
    expect((await istek("/api/youtube")).govde.kanallar).toEqual([]);
  });

  it("OAuth dinleyicisi zaman aşımında kapanır", async () => {
    baslat({ youtubeBaglamaMs: 50 });
    await istek("/api/youtube/istemci", istemci());
    const r = await istek("/api/youtube/bagla", {});
    await vi.waitFor(async () => expect((await istek("/api/youtube/bagla")).govde).toMatchObject({ durum: "hata", hata: { kod: "yetki_gerekli" } }));
    const geri = new URL(r.govde.yetki_url).searchParams.get("redirect_uri")!;
    await expect(fetch(geri)).rejects.toThrow();
    expect(googleIstekleri).toHaveLength(0);
  });

  it("özel yükleme kesintiden sürer, §4.18 kaydı yazar ve tekrar için yeniden ister", async () => {
    baslat();
    isHazirla();
    await baglan();
    kip = "kesinti";
    await yukle();
    await vi.waitFor(async () => expect((await yuklemeDurumu()).govde.durum).toBe("bitti"));
    expect(googleIstekleri.filter(({ yol }) => yol === "/session").map(({ aralik }) => aralik)).toEqual(["bytes 0-15/16", "bytes */16", "bytes 6-15/16"]);
    expect(googleIstekleri.find(({ yol }) => yol === "/upload/videos")?.govde).toEqual({
      snippet: { title: "Paket başlığı", description: "Paket açıklaması", tags: [], categoryId: "20", defaultLanguage: "en", defaultAudioLanguage: "en" },
      status: { privacyStatus: "private", selfDeclaredMadeForKids: false, embeddable: true },
    });
    const satir = JSON.parse(fs.readFileSync(kayitYolu, "utf8"));
    const beklenen = { video_id: VIDEO, url: `https://youtu.be/${VIDEO}`, gorunurluk: "gizli", kanal: "@ornek_kanal", zaman: expect.any(String) };
    expect(satir).toEqual({ paket: PAKET, ...beklenen });
    expect((await istek("/api/is/ornek")).govde.yukleme).toEqual(beklenen);
    expect(await istek("/api/is/ornek/yukle", { onay: "ornek" })).toMatchObject({ durum: 409, govde: { kod: "zaten_yuklendi" } });
    kip = "normal";
    expect((await istek("/api/is/ornek/yukle", { onay: "ornek", yeniden: true })).durum).toBe(202);
    await vi.waitFor(async () => expect((await yuklemeDurumu()).govde.durum).toBe("bitti"));
    expect(fs.readFileSync(kayitYolu, "utf8").trim().split("\n")).toHaveLength(2);
  });

  it("401 için yalnız bir yenileme yapar", async () => {
    baslat();
    isHazirla();
    await baglan();
    kip = "401";
    await yukle();
    await vi.waitFor(async () => expect((await yuklemeDurumu()).govde.durum).toBe("bitti"));
    expect(googleIstekleri.filter(({ yol }) => yol === "/token")).toHaveLength(2);
  });

  it("Google kota hatasını sırları yansıtmadan bildirir", async () => {
    baslat();
    isHazirla();
    await baglan();
    kip = "kota";
    await yukle();
    await vi.waitFor(async () => expect((await yuklemeDurumu()).govde).toMatchObject({ durum: "hata", hata: { kod: "kota_doldu" }, yukleme: null }));
    expect(fs.existsSync(kayitYolu)).toBe(false);
    expect((await istek("/api/youtube")).govde.kota.bugun_harcanan_tahmini).toBe(1600);
  });

  it("seçili kapak başarısızsa yükleme biter ve bilgi SSE'ye gider", async () => {
    baslat();
    isHazirla({}, true, true);
    await baglan();
    const olaylar: unknown[] = [];
    const ayril = u.yayin.abone("is:ornek", (olay) => { olaylar.push(olay); gorunen.push(JSON.stringify(olay)); });
    try {
      await yukle();
      await vi.waitFor(async () => expect((await yuklemeDurumu()).govde).toEqual({ durum: "bitti", yuzde: 100, hata: null, yukleme: expect.any(Object) }));
      expect(googleIstekleri.find(({ yol }) => yol === "/upload/videos")?.govde).toMatchObject({
        snippet: { title: "Seçili başlık", description: "Seçili açıklama", tags: ["oyun"] },
      });
      expect(olaylar).toEqual(expect.arrayContaining([expect.objectContaining({ tur: "durum", ileti: expect.stringMatching(/kapak/i) })]));
      expect((await istek("/api/youtube")).govde.kota.bugun_harcanan_tahmini).toBe(1650);
    } finally {
      ayril();
    }
  });
});
