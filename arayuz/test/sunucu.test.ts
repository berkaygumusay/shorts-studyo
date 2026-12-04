import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kesitKanaliYaz } from "./yardimci/kanal.js";
import { AjanModelleri } from "../src/ajan-modelleri.js";
import { AjanAyariSemasi, kilitAl, uygulamaKur as uygulamaKurHam, type UygulamaOrtami } from "../src/ana.js";
import { isOku, isYaz, olayEkle, olaylariOku } from "../src/durum.js";
import { Bulunamadi, Cakisma, DiskDolu, GecersizGirdi, Kilitli, MotorHatasi, Reddedildi } from "../src/hatalar.js";
import { hazirligiTasi } from "../src/hazirlik-alani.js";
import { IsAkisi } from "../src/is-akisi.js";
import { gercekCalistirici, Motor, type Calistirici } from "../src/motor.js";
import { Oturum } from "../src/oturum.js";
import { API_SURUMU, OZELLIKLER } from "../src/yetenekler.js";
import { Butunluk, KILIT_ILETISI } from "../src/butunluk.js";
import { OlayYayini, Rezervasyon, Sira, isKanali, kaydetVeYayinla, kesifKanali } from "../src/sira.js";
import { kayitliSahteAjan } from "./yardimci/karma.js";
import { dosyaIcerigiBekle, kosulBekle } from "./yardimci/bekle.js";
import { sunucuyuKur, type IsArayuzu, type KesifArayuzu } from "../src/sunucu.js";
import { ADIMLAR, type IsKaydi, type Kesif } from "../src/tipler.js";
import type { Kokler } from "../src/yollar.js";

const PORT = 4317;
const TOKEN = "a1".repeat(32);
const CEREZ = "b2".repeat(32);
const SHA = "c3".repeat(32);
const CSP = "default-src 'none'; frame-ancestors 'none'";

const OYUN = { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: [], yayinci: null };
const kesifKaydi = (kimlik = "k-abcdefghij"): Kesif => ({
  kimlik,
  girdi: "rdr2",
  durum: "tur_bekliyor",
  oyun: OYUN,
  belirsiz: [],
  turler: [],
  secilen_tur: null,
  konular: [],
  reddedilen: [],
  oturum: null,
  hata: null,
  kesif_asamasi: null,
  tarama_baslangici: null,
  hata_asamasi: null,
  kalan_sure_tahmini_ms: null,
  olusturma: "2026-01-01T00:00:00.000Z",
});
const isKaydi = (aday = "x"): IsKaydi =>
  ({ aday, oyun: OYUN, tur: "gizem", baslik: "Baslik", kesif: "k-abcdefghij", asama: "metin_onayi", durum: "bekliyor", adimlar: Object.fromEntries(ADIMLAR.map((a) => [a, "bekliyor"])), cekimler_sha: null, onayli_metin_sha: null, guncelleme: "2026-01-02T00:00:00.000Z" }) as unknown as IsKaydi;

let k: Kokler;
let yayin: OlayYayini;
let sira: Sira;
let kilitli: boolean;
let kilitNedeni: string | null = null;
let disk: number;
let modeller: AjanModelleri;
let kesif: { [A in keyof KesifArayuzu]: ReturnType<typeof vi.fn> };
let is: { [A in keyof IsArayuzu]: ReturnType<typeof vi.fn> };
let oturum: Oturum;
let app: ReturnType<typeof sunucuyuKur>;
let acik: ReadableStreamDefaultReader<Uint8Array>[];

function sunucu(ek: { kalpAtisiMs?: number; azamiAkis?: number; calistirici?: Calistirici } = {}): void {
  app = sunucuyuKur({
    k,
    kesif: kesif as unknown as KesifArayuzu,
    is: is as unknown as IsArayuzu,
    sira,
    modeller,
    motor: new Motor(k, ek.calistirici ?? vi.fn(), {}),
    yayin,
    oturum,
    port: PORT,
    diskBosGb: () => disk,
    turler: { gizem: { ad: "Gizem", aciklama: "açıklama", uretilebilir: true, sorgular: ["{oyun} mystery"] } },
    butunluk: { get kilitli() { return kilitli; }, get kilitNedeni() { return kilitNedeni; } },
    ...ek,
  });
}

type Secenek = { method?: string; govde?: unknown; ham?: string; cerez?: string | null; host?: string; baslik?: Record<string, string>; tur?: string | null; xarayuz?: boolean };

function ist(yol: string, s: Secenek = {}): Promise<Response> {
  const baslik: Record<string, string> = { Host: s.host ?? `127.0.0.1:${PORT}`, ...s.baslik };
  if (s.cerez !== null) baslik.Cookie = `arayuz_oturum=${s.cerez ?? CEREZ}`;
  const yontem = s.method ?? (s.ham !== undefined || s.govde !== undefined ? "POST" : "GET");
  if (yontem === "POST" && s.xarayuz !== false) baslik["X-Arayuz"] = "1";
  const ham = s.ham ?? (s.govde !== undefined ? JSON.stringify(s.govde) : undefined);
  if (ham !== undefined && s.tur !== null) baslik["Content-Type"] = s.tur ?? "application/json";
  return Promise.resolve(app.request(`http://127.0.0.1:${PORT}${yol}`, { method: s.method ?? (ham !== undefined ? "POST" : "GET"), headers: baslik, ...(ham !== undefined ? { body: ham } : {}) }));
}
const post = (yol: string, govde?: unknown, s: Secenek = {}): Promise<Response> => ist(yol, { method: "POST", ...(govde !== undefined ? { govde } : {}), ...s });

type Blok = { id?: string; event?: string; data?: string; yorum?: string };

async function bloklar(r: Response, adet: number, olcut: (b: Blok) => boolean = () => true): Promise<{ blok: Blok[]; okuyucu: ReadableStreamDefaultReader<Uint8Array> }> {
  const okuyucu = r.body!.getReader();
  acik.push(okuyucu);
  return { blok: await dahaOku(okuyucu, adet, olcut), okuyucu };
}
const kod = new TextDecoder();
const tamponlar = new WeakMap<object, string>();
async function dahaOku(okuyucu: ReadableStreamDefaultReader<Uint8Array>, adet: number, olcut: (b: Blok) => boolean = () => true): Promise<Blok[]> {
  const sonuc: Blok[] = [];
  let tampon = tamponlar.get(okuyucu) ?? "";
  while (sonuc.length < adet) {
    const i = tampon.indexOf("\n\n");
    if (i < 0) {
      const { value, done } = await okuyucu.read();
      if (done) break;
      tampon += kod.decode(value, { stream: true });
      continue;
    }
    const ham = tampon.slice(0, i);
    tampon = tampon.slice(i + 2);
    const b: Blok = {};
    for (const satir of ham.split("\n")) {
      if (satir.startsWith("id: ")) b.id = satir.slice(4);
      else if (satir.startsWith("event: ")) b.event = satir.slice(7);
      else if (satir.startsWith("data: ")) b.data = satir.slice(6);
      else if (satir.startsWith(":")) b.yorum = satir.slice(1).trim();
    }
    if (olcut(b)) sonuc.push(b);
  }
  tamponlar.set(okuyucu, tampon);
  return sonuc;
}

beforeEach(() => {
  const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sunucu-")));
  k = { depo: path.join(t, "depo"), isler: path.join(t, "depo", "isler"), kuyruk: path.join(t, "depo", "kuyruk"), inceleme: path.join(t, "depo", "inceleme"), kesif: path.join(t, "depo", "kesif"), islenen: path.join(t, "depo", "islenen.jsonl") };
  for (const d of [k.depo, k.isler, k.kuyruk, k.inceleme, k.kesif]) fs.mkdirSync(d, { recursive: true });
  kesitKanaliYaz(k.depo);
  yayin = new OlayYayini();
  sira = new Sira();
  modeller = new AjanModelleri({ isler: k.isler, sira });
  kilitli = false;
  disk = 50;
  acik = [];
  kesif = {
    baslat: vi.fn(() => kesifKaydi()),
    oyunSec: vi.fn(() => kesifKaydi()),
    turSec: vi.fn(() => kesifKaydi()),
    oku: vi.fn((kimlik: string) => (kimlik === "k-abcdefghij" ? kesifKaydi() : null)),
    listele: vi.fn(() => ["k-abcdefghij"]),
  };
  is = {
    konuSec: vi.fn(async () => isKaydi()),
    oku: vi.fn((ad: string) => (ad === "iyi" ? isKaydi() : null)),
    taslakOku: vi.fn(() => null),
    taslakIste: vi.fn(() => isKaydi()),
    taslakDurumu: vi.fn(() => ({ durum: "yok", cekimler_sha: null, uretim: null, sure_ms: null, genislik: null, yukseklik: null })),
    stilAyarla: vi.fn(),
    cekimYeniden: vi.fn(),
    cekimYenidenDurumu: vi.fn(),
    varyantBaslat: vi.fn(),
    varyantlarOku: vi.fn(),
    varyantMedyaPaketi: vi.fn(),
    muzikDegisimDurumu: vi.fn(() => ({ durum: "yok", hata: null, muzik: null })),
    muzikAyarla: vi.fn(),
    onayliMetinOku: vi.fn(() => null),
    metniDuzelt: vi.fn(() => isKaydi()),
    metniOnayla: vi.fn(async () => isKaydi()),
    durdur: vi.fn(() => isKaydi()),
    surdur: vi.fn(() => isKaydi()),
    listele: vi.fn(() => ["iyi"]),
  };
  const degerler = [TOKEN, CEREZ];
  oturum = new Oturum(() => degerler.shift() ?? "d4".repeat(32));
  expect(oturum.tekKullanimlik).toBe(TOKEN);
  expect(oturum.degistir(TOKEN)).toBe(CEREZ);
  sunucu();
});

afterEach(async () => {
  for (const o of acik) await o.cancel().catch(() => {});
  vi.restoreAllMocks();
});

it("kilitliyken kayıtlı GET API uçlarının hiçbiri motor başlatmaz", async () => {
  const calistirici = vi.fn<Calistirici>(async () => ({
    kod: 0, out: JSON.stringify({ gelen_dizin: "", ogeler: [], gelen: [] }), err: "",
  }));
  // Motor kilidi enjekte edilmez; sunucunun kendi denetimi tek başına yeterli olmalı.
  sunucu({ calistirici });
  kilitli = true;

  const paket = path.join(k.inceleme, "2026-11-21-bigfoot");
  const isPaketi = path.join(k.inceleme, "2026-11-21-iyi");
  const isDizini = path.join(k.isler, "iyi");
  const cikti = path.join(isDizini, "cikti");
  fs.mkdirSync(paket);
  fs.mkdirSync(path.join(isPaketi, "kancalar"), { recursive: true });
  fs.mkdirSync(cikti, { recursive: true });
  fs.mkdirSync(path.join(isDizini, "ara"));
  fs.writeFileSync(path.join(paket, "bigfoot.mp4"), "paket");
  fs.writeFileSync(path.join(cikti, "iyi-taslak.mp4"), "taslak");
  fs.writeFileSync(path.join(isPaketi, "kancalar", "v-1.mp4"), "varyant");
  is.oku.mockImplementation((ad: string) => ad === "iyi" ? { ...isKaydi(), asama: "bitti", durum: "bitti", paket: isPaketi, kardes: { grup: "iyi", sira: 1 as const } } : null);

  const ornekKayit = JSON.parse(fs.readFileSync(new URL("../ornekler/v3/is.json", import.meta.url), "utf8")).kayit;
  isYaz(k, "iyi", { ...ornekKayit, paket: isPaketi, cekimler_sha: null, onayli_metin_sha: null });
  const varyantMedya = "/api/is/iyi/varyant/v-1/medya/video";
  fs.writeFileSync(path.join(isDizini, "ara", "varyantlar.json"), JSON.stringify({ ogeler: [{
    kimlik: "v-1", kanca: "There's a secret in Red Dead Redemption 2.", durum: "bitti", sure_sn: 5,
    kontrol: null, hata: null, medya: varyantMedya, olusturma: "2026-11-21T00:00:00.000Z",
  }] }));
  const butunluk = new Butunluk(k);
  butunluk.kilitle("test");
  const akis = new IsAkisi({ k, sira, yayin, butunluk, motor: new Motor(k, calistirici, {}), rezervasyon: new Rezervasyon(),
    ajan: { calistir: vi.fn(() => { throw new Error("ajan çalışmamalı"); }) }, kesifOku: () => null, diskBosGb: () => disk });
  is.cekimYenidenDurumu.mockImplementation(akis.cekimYenidenDurumu.bind(akis));
  is.varyantlarOku.mockImplementation(akis.varyantlarOku.bind(akis));
  is.varyantMedyaPaketi.mockImplementation(akis.varyantMedyaPaketi.bind(akis));

  fs.copyFileSync(new URL("../../ayar.json", import.meta.url), path.join(k.depo, "ayar.json"));
  const ornekler: Record<string, string> = {
    "/api/kesif/:kimlik": "/api/kesif/k-abcdefghij",
    "/api/kesif/:kimlik/olaylar": "/api/kesif/k-abcdefghij/olaylar",
    "/api/is/:ad": "/api/is/iyi",
    "/api/is/:ad/medya/:anahtar": "/api/is/iyi/medya/taslak",
    "/api/is/:ad/muzik-degisim": "/api/is/iyi/muzik-degisim",
    "/api/is/:ad/cekim-yeniden": "/api/is/iyi/cekim-yeniden",
    "/api/is/:ad/varyantlar": "/api/is/iyi/varyantlar",
    "/api/is/:ad/varyant/:kimlik/medya/video": varyantMedya,
    "/api/is/:ad/sureler": "/api/is/iyi/sureler",
    "/api/is/:ad/kontrol": "/api/is/iyi/kontrol",
    "/api/is/:ad/cekimler": "/api/is/iyi/cekimler",
    "/api/is/:ad/ozgunluk": "/api/is/iyi/ozgunluk",
    "/api/konu/:grup/karsilastir": "/api/konu/iyi/karsilastir",
    "/api/is/:ad/taslak": "/api/is/iyi/taslak",
    "/api/is/:ad/yayin": "/api/is/iyi/yayin",
    "/api/is/:ad/yukleme": "/api/is/iyi/yukleme",
    "/api/is/:ad/olaylar": "/api/is/iyi/olaylar",
    "/api/is/:ad/silme-onizleme": "/api/is/iyi/silme-onizleme",
    "/api/paket/:kimlik": "/api/paket/2026-11-21-bigfoot",
    "/api/paket/:kimlik/medya/:anahtar": "/api/paket/2026-11-21-bigfoot/medya/video",
    "/api/paket/:kimlik/kontrol": "/api/paket/2026-11-21-bigfoot/kontrol",
    "/api/paket/:kimlik/silme-onizleme": "/api/paket/2026-11-21-bigfoot/silme-onizleme",
    "/api/muzik/:kimlik/medya": "/api/muzik/m-abcdefghij/medya",
    "/api/oyun/:anahtar/kucuk-resim": "/api/oyun/ayar-yok/kucuk-resim",
    "/api/kanal/:kimlik/logo": "/api/kanal/easter-egg-lab/logo",
    "/api/bolum/:bolum": "/api/bolum/ornek",
    "/api/bolum/:bolum/yukleme": "/api/bolum/ornek/yukleme",
    "/api/bolum/:bolum/olaylar": "/api/bolum/ornek/olaylar",
    "/api/bolum/:bolum/medya/:anahtar": "/api/bolum/ornek/medya/contact",
  };
  const yollar = app.routes.filter((r) => r.method === "GET" && r.path.startsWith("/api/")).map((r) => r.path);
  expect(yollar.filter((yol) => yol.includes(":")).sort()).toEqual(Object.keys(ornekler).sort());
  expect(yollar).toContain("/api/muzik");
  expect(yollar).toContain("/api/oncelik");
  expect(yollar).toContain("/api/uretim");
  expect(yollar).toContain("/api/kanallar");
  expect(yollar).toContain("/api/bolumler");
  expect(yollar).toEqual(expect.arrayContaining(["/api/animasyon/siniflar", "/api/animasyon/oner", "/api/animasyon/seri"]));
  expect(yollar).toEqual(expect.arrayContaining(["/api/youtube", "/api/youtube/bagla"]));
  for (const yol of ["/api/uretim", "/api/is/:ad/yayin/oner", "/api/is/:ad/yayin/secim",
    "/api/bolum/:bolum/metin-onayla", "/api/bolum/:bolum/muzik", "/api/bolum/:bolum/surdur", "/api/bolum/:bolum/yukle"]) {
    expect(app.routes.some((r) => r.method === "POST" && r.path === yol)).toBe(true);
  }

  for (const yol of yollar) {
    const yanit = await ist(ornekler[yol] ?? yol);
    if (yol.startsWith("/api/muzik")) {
      expect.soft(yanit.status, yol).toBe(423);
      expect.soft(await yanit.json(), yol).toEqual({ hata: KILIT_ILETISI });
    } else if (yol.startsWith("/api/animasyon/") || yol.startsWith("/api/bolum/") || yol === "/api/bolumler") {
      expect.soft(yanit.status, yol).toBe(409);
      expect.soft(await yanit.json(), yol).toMatchObject({ kod: "uretim_turu" });
    } else if (yol.startsWith("/api/oyun") || yol === "/api/kanal/:kimlik/logo") {
      expect.soft(yanit.status, yol).toBe(404);
    } else {
      expect.soft(yanit.status, yol).toBe(200);
      await yanit.body?.cancel();
    }
  }
  expect(calistirici).not.toHaveBeenCalled();
});

// Gerçek süreç grubu başlatan testlerin sızıntı güvencesi: test düşse/zaman aşsa da grup SIGKILL edilir.
const sunucuPgidleri: number[] = [];
afterEach(() => {
  for (const p of sunucuPgidleri.splice(0)) {
    if (!Number.isSafeInteger(p) || p <= 1) continue;
    try {
      process.kill(-p, "SIGKILL");
    } catch {
      /* zaten yok */
    }
  }
});

describe("başlıklar ve oturum", () => {
  it("Host, Cookie, Origin ve Sec-Fetch-Site işleyiciye ulaşır; çerezle 200, çerezsiz 403", async () => {
    expect((await ist("/api/durum")).status).toBe(200);
    expect((await ist("/api/durum", { cerez: null })).status).toBe(403);
    expect((await ist("/api/durum", { cerez: "yanlis" })).status).toBe(403);
    expect((await ist("/api/durum", { cerez: CEREZ.slice(0, 10) })).status).toBe(403);
  });

  it("çerezsiz POST 403; işlev çağrılmaz", async () => {
    const r = await post("/api/kesif", { oyun_adi: "rdr2" }, { cerez: null });
    expect(r.status).toBe(403);
    expect(kesif.baslat).not.toHaveBeenCalled();
  });

  it("yanlış Host 403 (/yok dahil); localhost kabul", async () => {
    expect((await ist("/api/durum", { host: "evil.example:4317" })).status).toBe(403);
    expect((await ist("/api/durum", { host: "127.0.0.1:9999" })).status).toBe(403);
    expect((await ist("/yok", { host: "evil.example" })).status).toBe(403);
    expect((await ist("/api/durum", { host: "127.0.0.1" })).status).toBe(403);
    expect((await ist("/api/durum", { host: `localhost:${PORT}` })).status).toBe(200);
    const yok = await app.request(`http://127.0.0.1:${PORT}/api/durum`, { headers: { Cookie: `arayuz_oturum=${CEREZ}` } });
    expect(yok.status).toBe(403); // Host başlığı yoksa
  });

  it("yabancı Origin 403 (GET dahil); aynı köken kabul; Origin: null 403", async () => {
    expect((await ist("/api/durum", { baslik: { Origin: "http://evil.example" } })).status).toBe(403);
    expect((await ist("/api/durum", { baslik: { Origin: `http://127.0.0.1:${PORT + 1}` } })).status).toBe(403);
    expect((await ist("/api/durum", { baslik: { Origin: "null" } })).status).toBe(403);
    expect((await post("/api/kesif", { oyun_adi: "x" }, { baslik: { Origin: "http://evil.example" } })).status).toBe(403);
    expect((await ist("/api/durum", { baslik: { Origin: `http://127.0.0.1:${PORT}` } })).status).toBe(200);
    expect((await ist("/api/durum", { baslik: { Origin: `http://localhost:${PORT}` } })).status).toBe(200);
    expect((await ist("/yok", { baslik: { Origin: "http://evil.example" } })).status).toBe(403);
  });

  it("Sec-Fetch-Site: cross-site 403", async () => {
    expect((await ist("/api/durum", { baslik: { "Sec-Fetch-Site": "cross-site" } })).status).toBe(403);
    expect((await ist("/api/durum", { baslik: { "Sec-Fetch-Site": "same-site" } })).status).toBe(403);
    expect((await ist("/api/durum", { baslik: { "Sec-Fetch-Site": "same-origin" } })).status).toBe(200);
    expect((await ist("/api/durum", { baslik: { "Sec-Fetch-Site": "none" } })).status).toBe(200);
  });

  it("kok_ve_b_artik_404_belirtec_harcanmaz", async () => {
    const taze = new Oturum(
      (() => {
        const d = [TOKEN, CEREZ];
        return () => d.shift()!;
      })(),
    );
    oturum = taze;
    sunucu();
    for (const yol of ["/", `/?b=${TOKEN}`, "/assets/a-1.js"]) {
      const r = await ist(yol, { cerez: null });
      expect(r.status, yol).toBe(404);
      expect(r.headers.get("content-type")).toBe("application/json; charset=utf-8");
      expect(r.headers.get("set-cookie")).toBeNull();
    }
    const g = await post("/api/oturum", { belirtec: TOKEN }, { cerez: null });
    expect(g.status).toBe(200);
    expect(g.headers.get("set-cookie")).toBe(`arayuz_oturum=${CEREZ}; HttpOnly; SameSite=Strict; Path=/`);
    expect((await ist("/api/durum", { cerez: CEREZ })).status).toBe(200);
  });
});

describe("yanıt başlıkları", () => {
  it("her yanıtta güvenlik başlıkları; /api/* no-store ve tam JSON içerik türü", async () => {
    const ornekler = [await ist("/api/durum"), await ist("/api/durum", { cerez: null }), await ist("/yok", { cerez: null }), await ist("/api/is/iyi"), await ist("/api/is/yok"), await ist("/api/is/..%2Fx")];
    for (const r of ornekler) {
      expect(r.headers.get("x-content-type-options")).toBe("nosniff");
      expect(r.headers.get("referrer-policy")).toBe("no-referrer");
      expect(r.headers.get("x-frame-options")).toBe("DENY");
      expect(r.headers.get("content-security-policy")).toBe(CSP);
    }
    for (const r of [ornekler[0]!, ornekler[1]!, ornekler[3]!, ornekler[4]!, ornekler[5]!]) {
      expect(r.headers.get("cache-control")).toBe("no-store");
      expect(r.headers.get("content-type")).toBe("application/json; charset=utf-8");
    }
  });
});

describe("istek doğrulama", () => {
  it("../x ve geçersiz ad 400 (arama yapılmadan); olmayan iş/keşif 404", async () => {
    for (const yol of ["/api/is/..%2Fx", "/api/is/A", "/api/kesif/..%2Fx", "/api/kesif/K_1", "/api/is/..%2Fx/olaylar", "/api/is/..%2Fx/durdur"]) {
      const r = await ist(yol, { method: yol.endsWith("durdur") ? "POST" : "GET" });
      expect(r.status, yol).toBe(400);
    }
    expect(is.oku).not.toHaveBeenCalled();
    expect(kesif.oku).not.toHaveBeenCalled();
    expect((await ist("/api/is/yok")).status).toBe(404);
    expect((await ist("/api/kesif/k-yokyokyok")).status).toBe(404);
    expect((await ist("/api/is/yok/olaylar")).status).toBe(404);
  });

  it("gövde: bilinmeyen alan, bozuk JSON, yanlış tür, yanlış içerik türü 400; 64 KB üstü 413", async () => {
    expect((await post("/api/kesif", { oyun_adi: "x", fazla: 1 })).status).toBe(400);
    expect((await post("/api/kesif", {})).status).toBe(400);
    expect((await post("/api/kesif", { oyun_adi: 5 })).status).toBe(400);
    expect((await ist("/api/kesif", { method: "POST", ham: "{bozuk" })).status).toBe(400);
    expect((await ist("/api/kesif", { method: "POST", ham: JSON.stringify({ oyun_adi: "x" }), tur: "text/plain" })).status).toBe(400);
    const buyuk = await post("/api/kesif", { oyun_adi: "x".repeat(70_000) });
    expect(buyuk.status).toBe(413);
    expect(kesif.baslat).not.toHaveBeenCalled();
    expect((await post("/api/is/iyi/metin-onayla", { metin: "m", taslak_sha: "kısa" })).status).toBe(400);
    expect((await post("/api/is/iyi/metin-onayla", { metin: "m" })).status).toBe(400);
    expect((await post("/api/is/iyi/metin-onayla", { metin: "m", taslak_sha: SHA, uyarilari_kabul: "evet" })).status).toBe(400);
    expect((await post("/api/is/iyi/metin-duzelt", { not: "n", x: 1 })).status).toBe(400);
  });

  it("durdur/surdur boş gövdeyle çalışır", async () => {
    expect((await ist("/api/is/iyi/durdur", { method: "POST" })).status).toBe(200);
    expect((await ist("/api/is/iyi/surdur", { method: "POST" })).status).toBe(200);
    expect(is.durdur).toHaveBeenCalledWith("iyi");
    expect(is.surdur).toHaveBeenCalledWith("iyi", {});
  });

  it("surdur ücret onayını ve özeti iletir, fazladan alanı reddeder", async () => {
    const onay = { ucretli_onay: true, metin_sha256: SHA };
    expect((await post("/api/is/iyi/surdur", onay)).status).toBe(200);
    expect(is.surdur).toHaveBeenCalledWith("iyi", onay);
    expect((await post("/api/is/iyi/surdur", { ...onay, baska: true })).status).toBe(400);
    expect(is.surdur).toHaveBeenCalledTimes(1);
  });
});

describe("uç noktalar", () => {
  it("GET /api/yetenekler: çerezsiz 403, çerezle 200, kilitliyken de 200", async () => {
    expect((await ist("/api/yetenekler", { cerez: null })).status).toBe(403);
    kilitli = true;
    const r = await ist("/api/yetenekler");
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ surum: 3, ozellikler: [...OZELLIKLER] });
    expect(OZELLIKLER).toEqual(expect.arrayContaining(["onceki_videolar", "ajan_modelleri", "yukleme_kaydi", "oyun_kucuk_resmi", "kanallar"]));
  });

  it("OZELLIKLER: anahtar biçimi ve tekrarsızlık", () => {
    expect(API_SURUMU).toBe(3);
    for (const a of OZELLIKLER) expect(a).toMatch(/^[a-z][a-z0-9_]*$/);
    expect(new Set(OZELLIKLER).size).toBe(OZELLIKLER.length);
  });

  it("POST /api/kesif 202; oyun ve tür seçimi; konu 202", async () => {
    const r = await post("/api/kesif", { oyun_adi: " rdr2 " });
    expect(r.status).toBe(202);
    expect((await r.json()) as Kesif).toMatchObject({ kimlik: "k-abcdefghij" });
    expect(kesif.baslat).toHaveBeenCalledWith(" rdr2 ");
    expect((await post("/api/kesif/k-abcdefghij/oyun", { ad: "RDR2" })).status).toBe(200);
    expect(kesif.oyunSec).toHaveBeenCalledWith("k-abcdefghij", "RDR2");
    expect((await post("/api/kesif/k-abcdefghij/tur", { anahtar: "gizem" })).status).toBe(200);
    expect(kesif.turSec).toHaveBeenCalledWith("k-abcdefghij", "gizem");
    const konu = await post("/api/kesif/k-abcdefghij/konu", { aday: "a--b" });
    expect(konu.status).toBe(202);
    expect(is.konuSec).toHaveBeenCalledWith("k-abcdefghij", "a--b");
    expect((await konu.json()) as IsKaydi).toMatchObject({ baslik: "Baslik" });
  });

  it("GET /api/durum ve /api/turler", async () => {
    sira.ekle("is:bir", (sinyal) => new Promise<void>((c) => sinyal.addEventListener("abort", () => c()))).catch(() => {});
    sira.ekle("is:iki", async () => {}).catch(() => {});
    disk = 12.5;
    kilitli = true;
    const d = (await (await ist("/api/durum")).json()) as Record<string, unknown>;
    expect(d).toMatchObject({ disk_bos_gb: 12.5, kilitli: true, sira: { calisan: "is:bir", bekleyenler: ["is:iki"] } });
    expect(d).not.toHaveProperty("ajan");
    expect(d.kesifler).toEqual([expect.objectContaining({ kimlik: "k-abcdefghij", durum: "tur_bekliyor" })]);
    expect(d.isler).toEqual([expect.objectContaining({ ad: "iyi", asama: "metin_onayi", durum: "bekliyor", baslik: "Baslik" })]);
    const t = (await (await ist("/api/turler")).json()) as { anahtar: string }[];
    expect(t).toEqual([{ anahtar: "gizem", ad: "Gizem", aciklama: "açıklama", uretilebilir: true }]);
    sira.iptal("is:bir");
    await sira.bosalt();
  });

  it("/api/durum bozuk bir kaydı atlar (tümü 500 olmaz)", async () => {
    is.listele.mockReturnValue(["iyi", "bozuk"]);
    is.oku.mockImplementation((ad: string) => {
      if (ad === "bozuk") throw new Error("okunamadı");
      return isKaydi();
    });
    const r = await ist("/api/durum");
    expect(r.status).toBe(200);
    expect(((await r.json()) as { isler: unknown[] }).isler).toHaveLength(1);
  });

  it("GET /api/is/:ad taslak + onaylı metin döner", async () => {
    const cikti = { metin: "Merhaba" };
    is.taslakOku.mockReturnValue({ cikti, sha: SHA });
    let g = (await (await ist("/api/is/iyi")).json()) as { kayit: IsKaydi; taslak: unknown; onayli_metin: unknown };
    expect(g.taslak).toEqual({ cikti, sha: SHA });
    expect(g.onayli_metin).toBeNull();
    is.onayliMetinOku.mockReturnValue("Onaylı metin.");
    g = (await (await ist("/api/is/iyi")).json()) as typeof g;
    expect(g.onayli_metin).toBe("Onaylı metin.");
    expect(is.onayliMetinOku).toHaveBeenCalledWith("iyi");
    expect(g).toMatchObject({ kontrol_raporu: null, ekran_yazilari: [], yayin: null });
  });

  it("bozuk taslak 500 vermez: taslak null ve taslak_okunamadi", async () => {
    is.taslakOku.mockImplementation(() => {
      throw new Error("bozuk json");
    });
    const r = await ist("/api/is/iyi");
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ taslak: null, taslak_okunamadi: true, onayli_metin: null });
  });

  it("metin-onayla isteği kabul edilince 202 ve kabul anındaki kayıt (karar akışta/GET'te); metin-duzelt 200", async () => {
    is.metniOnayla.mockResolvedValueOnce({ ...isKaydi(), durum: "sirada" });
    const r = await post("/api/is/iyi/metin-onayla", { metin: "m", taslak_sha: SHA });
    expect(r.status).toBe(202);
    expect(await r.json()).toMatchObject({ durum: "sirada" });
    expect((await post("/api/is/iyi/metin-duzelt", { not: "n" })).status).toBe(200);
  });

  it("metin-onayla gövdesi akışa aynen geçer", async () => {
    await post("/api/is/iyi/metin-onayla", { metin: "m", taslak_sha: SHA });
    expect(is.metniOnayla).toHaveBeenCalledWith("iyi", "m", false, SHA);
    await post("/api/is/iyi/metin-onayla", { metin: "m", taslak_sha: SHA, uyarilari_kabul: true });
    expect(is.metniOnayla).toHaveBeenLastCalledWith("iyi", "m", true, SHA);
    await post("/api/is/iyi/metin-duzelt", { not: "daha kısa" });
    expect(is.metniDuzelt).toHaveBeenCalledWith("iyi", "daha kısa");
  });
});

describe("hata eşlemesi", () => {
  it.each([
    [new GecersizGirdi("g"), 400],
    [new Bulunamadi("b"), 404],
    [new Cakisma("c"), 409],
    [new Reddedildi("r"), 422],
    [new Kilitli("k"), 423],
    [new DiskDolu("d"), 507],
  ])("%s -> %i ve { hata } gövdesi", async (hata, durum) => {
    is.konuSec.mockRejectedValue(hata);
    const r = await post("/api/kesif/k-abcdefghij/konu", { aday: "a" });
    expect(r.status).toBe(durum);
    expect(await r.json()).toEqual({ hata: hata.message });
  });

  it("beklenmeyen hata 500 ve sabit ileti; ham ileti ve yığın sızmaz", async () => {
    const hatalar = vi.spyOn(console, "error").mockImplementation(() => {});
    is.konuSec.mockRejectedValue(new Error("/gizli/yol ve sir-123"));
    const r = await post("/api/kesif/k-abcdefghij/konu", { aday: "a" });
    expect(r.status).toBe(500);
    const g = await r.text();
    expect(g).not.toContain("gizli");
    expect(g).not.toContain("at ");
    expect(JSON.parse(g)).toEqual({ hata: "sunucu hatası" });
    is.konuSec.mockRejectedValue(new MotorHatasi("topla", 1, ["gizli satır"]));
    expect(await (await post("/api/kesif/k-abcdefghij/konu", { aday: "a" })).json()).toEqual({ hata: "sunucu hatası" });
    expect(JSON.stringify(hatalar.mock.calls)).not.toContain("gizli");
  });

  it("eşzamanlı çift metin-onayla: biri 409", async () => {
    const rez = new Rezervasyon();
    let birak!: () => void;
    const kapi = new Promise<void>((c) => (birak = c));
    is.metniOnayla.mockImplementation(async () => {
      if (!rez.al("onay:iyi")) throw new Cakisma("bu iş için metin onayı zaten sürüyor");
      try {
        await kapi;
        return isKaydi();
      } finally {
        rez.birak("onay:iyi");
      }
    });
    const govde = { metin: "m", taslak_sha: SHA };
    const a = post("/api/is/iyi/metin-onayla", govde);
    const b = post("/api/is/iyi/metin-onayla", govde);
    const ikinci = await Promise.race([a, b]);
    expect(ikinci.status).toBe(409);
    birak();
    const durumlar = [(await a).status, (await b).status].sort();
    expect(durumlar).toEqual([202, 409]);
  });

  it("tıklanamayan konu 422; disk dolu 507; kilitli 423", async () => {
    is.konuSec.mockRejectedValueOnce(new Reddedildi("tek kaynak"));
    expect((await post("/api/kesif/k-abcdefghij/konu", { aday: "a" })).status).toBe(422);
    is.konuSec.mockRejectedValueOnce(new DiskDolu("disk"));
    expect((await post("/api/kesif/k-abcdefghij/konu", { aday: "a" })).status).toBe(507);
    is.konuSec.mockRejectedValueOnce(new Kilitli("kilit"));
    expect((await post("/api/kesif/k-abcdefghij/konu", { aday: "a" })).status).toBe(423);
  });
});

describe("canlı olaylar (SSE)", () => {
  const olay = (n: number) => ({ sira: n, zaman: "2026-01-01T00:00:00.000Z", tur: "durum" as const, ileti: `olay ${n}` });

  function gunluk(n: number): void {
    for (let i = 1; i <= n; i++) olayEkle(k, "iyi", { tur: "durum", ileti: `olay ${i}` });
  }

  it("başlıklar; ?sonra=3 4. olaydan başlar, sonra canlı olayı iletir; id = sira", async () => {
    gunluk(5);
    const r = await ist("/api/is/iyi/olaylar?sonra=3");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toMatch(/^text\/event-stream/);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    const { blok, okuyucu } = await bloklar(r, 2);
    expect(blok.map((b) => b.id)).toEqual(["4", "5"]);
    expect(blok.every((b) => b.event === "olay")).toBe(true);
    expect(JSON.parse(blok[0]!.data!)).toMatchObject({ sira: 4, ileti: "olay 4" });
    expect(yayin.aboneSayisi(isKanali("iyi"))).toBe(1);
    yayin.yayinla(isKanali("iyi"), olay(6));
    yayin.yayinla(isKanali("iyi"), olay(6)); // yinelenen sira bir kez gider
    yayin.yayinla(isKanali("iyi"), olay(7));
    const canli = await dahaOku(okuyucu, 2);
    expect(canli.map((b) => b.id)).toEqual(["6", "7"]);
    await okuyucu.cancel();
    await vi.waitFor(() => expect(yayin.aboneSayisi(isKanali("iyi"))).toBe(0));
  });

  it("ilerleme imleci değiştirmez, ses zarfı yeniden bağlanınca okunur", async () => {
    gunluk(1);
    const yol = "/api/is/iyi/olaylar";
    const { okuyucu } = await bloklar(await ist(yol), 1);
    const ilerleme = { yuzde: 40, kalan_sure_tahmini_ms: 1500 };
    yayin.canliIsOlayi(k, "iyi", { tur: "motor", adim: "kur", ileti: "ilerleme", ilerleme }, new Date());
    const ek = { cesit: "ses_zarfi", ornek_araligi_ms: 2, tepe_degerleri: [0, 1] };
    kaydetVeYayinla(k, yayin, "iyi", { tur: "motor", ileti: "ses zarfı", ek });

    const [canli, kayitli] = await dahaOku(okuyucu, 2);
    expect(canli).toMatchObject({ event: "olay" });
    expect(canli?.id).toBeUndefined();
    expect(JSON.parse(canli!.data!)).toMatchObject({ sira: 0, ilerleme });
    expect(kayitli?.id).toBe("2");
    expect(JSON.parse(kayitli!.data!)).toMatchObject({ sira: 2, ek });
    await okuyucu.cancel();

    const yeniden = await bloklar(await ist(yol, { baslik: { "Last-Event-ID": "1" } }), 1);
    expect(yeniden.blok).toEqual([kayitli]);
    await yeniden.okuyucu.cancel();
  });

  it("Last-Event-ID başlığı ?sonra'yı yener; ikisi de yoksa baştan", async () => {
    gunluk(5);
    const a = await bloklar(await ist("/api/is/iyi/olaylar?sonra=1", { baslik: { "Last-Event-ID": "4" } }), 1);
    expect(a.blok.map((b) => b.id)).toEqual(["5"]);
    const b = await bloklar(await ist("/api/is/iyi/olaylar"), 5);
    expect(b.blok.map((x) => x.id)).toEqual(["1", "2", "3", "4", "5"]);
    expect((await ist("/api/is/iyi/olaylar?sonra=-1")).status).toBe(400);
    expect((await ist("/api/is/iyi/olaylar?sonra=abc")).status).toBe(400);
    expect((await ist("/api/is/iyi/olaylar", { baslik: { "Last-Event-ID": "x" } })).status).toBe(400);
  });

  it.each([false, true])("ön koşu canlı imleci ilerletmez (taşınır: %s)", async (tasinsin) => {
    sunucu({ kalpAtisiMs: 10 });
    gunluk(2);
    const yol = "/api/is/iyi/olaylar";
    const { blok, okuyucu } = await bloklar(await ist(yol + "?sonra=1"), 1);
    const alan = fs.mkdtempSync(path.join(path.dirname(k.isler), "hazirlik-"));
    const klon = { ...k, isler: path.join(alan, "isler") };
    // Üretim kodunda motor ve adım yazıcısı aynı hazırlık köklerini kullanır.
    yayin.onKosuKokunuIsaretle(klon);
    for (const ileti of ["ön koşu 1", "ön koşu 2"]) kaydetVeYayinla(klon, yayin, "iyi", { tur: "motor", ileti });
    const gecici = await dahaOku(okuyucu, 2, (b) => b.event === "olay");
    expect(gecici.map(({ id, data }) => [id, JSON.parse(data!).sira, JSON.parse(data!).ileti])).toEqual([
      [undefined, 0, "ön koşu 1"], [undefined, 0, "ön koşu 2"],
    ]);
    expect(olaylariOku(k, "iyi").map(({ sira }) => sira)).toEqual([1, 2]);

    if (tasinsin) {
      // Ön koşu canlı yayınlandıktan sonra gerçek günlüğe yeni bir olay eklenebilir.
      kaydetVeYayinla(k, yayin, "iyi", { tur: "durum", ileti: "ara olay" });
      const tasindi = hazirligiTasi(k, "iyi", { yol: alan, k: klon, koklerDegismedi: () => true, kaynakDegismedi: () => true }, (olaylar) => {
        for (const olay of olaylar) yayin.isOlayiYayinla(k, "iyi", olay);
      });
      expect(tasindi).toBe(true);
    } else {
      fs.rmSync(alan, { recursive: true });
    }
    kaydetVeYayinla(k, yayin, "iyi", { tur: "durum", ileti: "gerçek koşu" });

    const beklenen = tasinsin ? ["3", "4", "5", "6"] : ["3"];
    const canli = await dahaOku(okuyucu, beklenen.length, (b) => b.event === "olay");
    const yeniden = await bloklar(await ist(yol + `?sonra=${blok[0]!.id}`), beklenen.length, (b) => b.event === "olay");
    expect(canli.map(({ id }) => id)).toEqual(beklenen);
    expect(yeniden.blok).toEqual(canli);
    expect(canli.map(({ data }) => JSON.parse(data!).ileti)).toEqual(tasinsin
      ? ["ara olay", "ön koşu 1", "ön koşu 2", "gerçek koşu"] : ["gerçek koşu"]);
  });

  it("keşif olayları kendi kanalında", async () => {
    const { blok, okuyucu } = await (async () => {
      const r = await ist("/api/kesif/k-abcdefghij/olaylar");
      expect(r.status).toBe(200);
      yayin.yayinla(kesifKanali("k-abcdefghij"), olay(1));
      return bloklar(r, 1);
    })();
    expect(blok[0]!.id).toBe("1");
    expect(yayin.aboneSayisi(kesifKanali("k-abcdefghij"))).toBe(1);
    await okuyucu.cancel();
    await vi.waitFor(() => expect(yayin.aboneSayisi(kesifKanali("k-abcdefghij"))).toBe(0));
  });

  it("kalp atışı yorum satırı gider", async () => {
    sunucu({ kalpAtisiMs: 10 });
    const { blok } = await bloklar(await ist("/api/is/iyi/olaylar"), 1);
    expect(blok[0]!.yorum).toBeDefined();
    expect(blok[0]!.id).toBeUndefined();
  });

  it("en çok 20 eşzamanlı akış; 21. 429; kapanınca yer açılır", async () => {
    sunucu({ azamiAkis: 2 });
    const a = await ist("/api/is/iyi/olaylar");
    const b = await ist("/api/is/iyi/olaylar");
    acik.push(a.body!.getReader(), b.body!.getReader());
    const c = await ist("/api/is/iyi/olaylar");
    expect(c.status).toBe(429);
    await acik[0]!.cancel();
    await vi.waitFor(async () => {
      const d = await ist("/api/is/iyi/olaylar");
      if (d.status === 200) acik.push(d.body!.getReader());
      expect(d.status).toBe(200);
    });
  });

  it("varsayılan sınır 20", async () => {
    sunucu();
    for (let i = 0; i < 20; i++) {
      const r = await ist("/api/is/iyi/olaylar");
      expect(r.status).toBe(200);
      acik.push(r.body!.getReader());
    }
    expect((await ist("/api/is/iyi/olaylar")).status).toBe(429);
  });
});

describe("native oturum", () => {
  beforeEach(() => {
    // üstteki beforeEach belirteci zaten harcadı: bu grup taze bir Oturum ister
    const degerler = [TOKEN, CEREZ];
    oturum = new Oturum(() => degerler.shift() ?? "d4".repeat(32));
    sunucu();
  });
  const COOKIE_DEGERI = `arayuz_oturum=${CEREZ}; HttpOnly; SameSite=Strict; Path=/`;

  it("oturum_post_cerez_verir", async () => {
    const r = await post("/api/oturum", { belirtec: TOKEN }, { cerez: null });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ oturum: true });
    expect(r.headers.get("set-cookie")).toBe(COOKIE_DEGERI);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect((await ist("/api/durum")).status).toBe(200);
  });

  it("oturum_ikinci_kullanim_403", async () => {
    expect((await post("/api/oturum", { belirtec: TOKEN }, { cerez: null })).status).toBe(200);
    const r = await post("/api/oturum", { belirtec: TOKEN }, { cerez: null });
    expect(r.status).toBe(403);
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(await r.json()).toEqual({ hata: "geçersiz ya da kullanılmış belirteç" });
  });

  it("oturum_yanlis_belirtec_403_ve_harcamaz", async () => {
    const r = await post("/api/oturum", { belirtec: "0".repeat(64) }, { cerez: null });
    expect(r.status).toBe(403);
    expect(r.headers.get("set-cookie")).toBeNull();
    expect((await post("/api/oturum", { belirtec: TOKEN }, { cerez: null })).status).toBe(200);
  });

  it("oturum_yanlis_host_origin_harcamaz", async () => {
    expect((await post("/api/oturum", { belirtec: TOKEN }, { cerez: null, host: "evil.example" })).status).toBe(403);
    expect((await post("/api/oturum", { belirtec: TOKEN }, { cerez: null, baslik: { Origin: "http://evil.example" } })).status).toBe(403);
    expect((await post("/api/oturum", { belirtec: TOKEN }, { cerez: null, baslik: { "Sec-Fetch-Site": "cross-site" } })).status).toBe(403);
    expect((await post("/api/oturum", { belirtec: TOKEN }, { cerez: null, baslik: { "Sec-Fetch-Site": "same-site" } })).status).toBe(403);
    expect((await post("/api/oturum", { belirtec: TOKEN }, { cerez: null })).status).toBe(200);
  });

  it("oturum_xarayuz_ve_json_sart", async () => {
    expect((await post("/api/oturum", { belirtec: TOKEN }, { cerez: null, xarayuz: false })).status).toBe(403);
    expect((await post("/api/oturum", { belirtec: TOKEN }, { cerez: null, tur: "text/plain" })).status).toBe(400);
    expect((await post("/api/oturum", { belirtec: TOKEN, fazla: 1 }, { cerez: null })).status).toBe(400);
    expect((await post("/api/oturum", { belirtec: 5 }, { cerez: null })).status).toBe(400);
    expect((await post("/api/oturum", { belirtec: "x".repeat(70_000) }, { cerez: null })).status).toBe(413);
    expect((await post("/api/oturum", { belirtec: TOKEN }, { cerez: null })).status).toBe(200);
  });

  it("oturum_kilitliyken_acilir", async () => {
    kilitli = true;
    const r = await post("/api/oturum", { belirtec: TOKEN }, { cerez: null });
    expect(r.status).toBe(200);
    expect(r.headers.get("set-cookie")).toBe(COOKIE_DEGERI);
    expect((await post("/api/kesif", { oyun_adi: "x" })).status).toBe(423);
  });

  it("oturum_get_ve_head_istisna_degil", async () => {
    expect((await ist("/api/oturum", { cerez: null })).status).toBe(403);
    expect((await post("/api/oturum/", { belirtec: TOKEN }, { cerez: null })).status).toBe(403);
  });

  it("oturum_head_405", async () => {
    // HEAD çerezle: normal kural (405); çerezsiz: 403.
    expect((await post("/api/oturum", { belirtec: TOKEN }, { cerez: null })).status).toBe(200);
    expect((await ist("/api/oturum", { method: "HEAD" })).status).toBe(405);
    expect((await ist("/api/oturum", { method: "HEAD", cerez: null })).status).toBe(403);
  });
});

describe("sırlar", () => {
  it("hiçbir yanıt gövdesi/başlığı (Set-Cookie hariç) ve hiçbir olay belirteç ya da çerezi içermez", async () => {
    gunlukOlay();
    const yanitlar: Response[] = [];
    for (const [yol, s] of [
      ["/api/durum", {}],
      ["/api/turler", {}],
      ["/api/is/iyi", {}],
      ["/api/kesif/k-abcdefghij", {}],
      ["/api/durum", { cerez: null }],
      ["/api/is/yok", {}],
      ["/yok", {}],
      ["/", {}],
      [`/?b=${"0".repeat(64)}`, { cerez: null }],
      [`/?b=${TOKEN}`, { cerez: null }],
      ["/api/is/iyi/metin-duzelt", { method: "POST", govde: { not: "x", y: 1 } }],
    ] as [string, Secenek][]) {
      yanitlar.push(await ist(yol, s));
    }
    yanitlar.push(await post("/api/kesif", { oyun_adi: "x" }));
    yanitlar.push(await post("/api/oturum", { belirtec: "0".repeat(64) }, { cerez: null }));
    yanitlar.push(await post("/api/oturum", { belirtec: TOKEN }, { cerez: null }));
    for (const r of yanitlar) {
      const metin = await r.text();
      const basliklar = [...r.headers].filter(([a]) => a !== "set-cookie").map(([a, d]) => `${a}: ${d}`).join("\n");
      for (const sir of [TOKEN, CEREZ]) {
        expect(metin).not.toContain(sir);
        expect(basliklar).not.toContain(sir);
      }
    }
    const { blok } = await bloklar(await ist("/api/is/iyi/olaylar"), 1);
    for (const b of blok) for (const sir of [TOKEN, CEREZ]) expect(JSON.stringify(b)).not.toContain(sir);
  });

  it("başarılı (200) oturum açma da belirteç/çerezi gövdeye ya da Set-Cookie dışı başlığa yazmaz", async () => {
    // Yukarıdaki tarama belirteç harcanmış olduğundan yalnız 403 yollarını görür: burada taze Oturum ile 200 yolu.
    const d = [TOKEN, CEREZ];
    oturum = new Oturum(() => d.shift()!);
    sunucu();
    const r = await post("/api/oturum", { belirtec: TOKEN }, { cerez: null });
    expect(r.status).toBe(200);
    expect(r.headers.get("set-cookie")).toContain(`arayuz_oturum=${CEREZ}`);   // çerez YALNIZ burada
    const metin = await r.text();
    const basliklar = [...r.headers].filter(([a]) => a !== "set-cookie").map(([a, v]) => `${a}: ${v}`).join("\n");
    for (const sir of [TOKEN, CEREZ]) {
      expect(metin).not.toContain(sir);
      expect(basliklar).not.toContain(sir);
    }
  });

  function gunlukOlay(): void {
    olayEkle(k, "iyi", { tur: "durum", ileti: "başladı" });
  }
});

describe("inceleme düzeltmeleri", () => {
  it("POST X-Arayuz: 1 başlığı olmadan 403; işlev çağrılmaz", async () => {
    const r = await post("/api/kesif", { oyun_adi: "x" }, { xarayuz: false });
    expect(r.status).toBe(403);
    expect((await post("/api/kesif", { oyun_adi: "x" }, { baslik: { "X-Arayuz": "0" }, xarayuz: false })).status).toBe(403);
    expect((await ist("/api/is/iyi/durdur", { method: "POST", xarayuz: false })).status).toBe(403);
    expect(kesif.baslat).not.toHaveBeenCalled();
    expect((await post("/api/kesif", { oyun_adi: "x" })).status).toBe(202);
    expect((await ist("/api/durum", { xarayuz: false })).status).toBe(200); // GET başlık istemez
  });

  it("HEAD her /api/* yolunda 405; akış sayısı ve abone değişmez; sonra GET çalışır", async () => {
    sunucu({ azamiAkis: 2 });
    for (const yol of ["/api/is/iyi/olaylar", "/api/kesif/k-abcdefghij/olaylar", "/api/durum", "/api/is/iyi"]) {
      const r = await ist(yol, { method: "HEAD" });
      expect(r.status, yol).toBe(405);
    }
    expect((await ist("/api/durum", { method: "HEAD", cerez: null })).status).toBe(403);
    expect(yayin.aboneSayisi(isKanali("iyi"))).toBe(0);
    expect(yayin.aboneSayisi(kesifKanali("k-abcdefghij"))).toBe(0);
    for (let i = 0; i < 2; i++) {
      const r = await ist("/api/is/iyi/olaylar", { method: "HEAD" });
      expect(r.status).toBe(405);
    }
    const g = await ist("/api/is/iyi/olaylar");
    expect(g.status).toBe(200);
    acik.push(g.body!.getReader());
  });

  it("gerçek Butunluk kilitliyken okumalar çalışır, her POST 423", async () => {
    const butunluk = new Butunluk(k);
    butunluk.kilitle("deneme");
    app = sunucuyuKur({ k, kesif: kesif as unknown as KesifArayuzu, is: is as unknown as IsArayuzu, sira, modeller, motor: new Motor(k, vi.fn(), {}), yayin, oturum, port: PORT, diskBosGb: () => disk, turler: {}, butunluk });
    const d = await ist("/api/durum");
    expect(d.status).toBe(200);
    expect(((await d.json()) as { kilitli: boolean }).kilitli).toBe(true);
    expect((await ist("/api/is/iyi")).status).toBe(200);
    for (const [yol, g] of [
      ["/api/kesif", { oyun_adi: "x" }],
      ["/api/kesif/k-abcdefghij/oyun", { ad: "x" }],
      ["/api/kesif/k-abcdefghij/tur", { anahtar: "x" }],
      ["/api/kesif/k-abcdefghij/konu", { aday: "x" }],
      ["/api/is/iyi/metin-duzelt", { not: "x" }],
      ["/api/is/iyi/metin-onayla", { metin: "m", taslak_sha: SHA }],
      ["/api/is/iyi/durdur", undefined],
      ["/api/is/iyi/surdur", undefined],
    ] as [string, unknown][]) {
      expect((await post(yol, g)).status, yol).toBe(423);
    }
    expect(kesif.baslat).not.toHaveBeenCalled();
  });
});

describe("keşif iptali", () => {
  const YOL = "/api/kesif/k-abcdefghij/iptal";
  const sonsuz = (sinyal: AbortSignal): Promise<never> => new Promise((_, red) => {
    if (sinyal.aborted) red(new Error("durduruldu"));
    else sinyal.addEventListener("abort", () => red(new Error("durduruldu")));
  });

  it("sirada_kesif_iptal_200: çalışan düşer, bekleyen 'iptal edildi' ile reddedilir, sıra boşalır", async () => {
    const calisan = sira.ekle("kesif:k-abcdefghij", sonsuz);
    const ikinci = sira.ekle("kesif:k-abcdefghij", async () => "calisti");
    const calisanSonuc = calisan.catch((e: Error) => e);
    const ikinciSonuc = ikinci.catch((e: Error) => e);
    expect(sira.bekleyenler()).toEqual(["kesif:k-abcdefghij"]);
    const r = await post(YOL);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ iptal: true });
    expect(((await ikinciSonuc) as Error).message).toContain("iptal edildi");
    expect(((await calisanSonuc) as Error).message).toBe("durduruldu");
    expect(sira.bekleyenler()).toEqual([]);
  });

  it("calisan_kesif_abort: çalışan işin sinyali aborted olur", async () => {
    let sinyal: AbortSignal | undefined;
    const is = sira.ekle("kesif:k-abcdefghij", (s) => { sinyal = s; return sonsuz(s); });
    const sonuc = is.catch(() => "bitti");
    await Promise.resolve(); // iş bir mikro görevde başlar
    expect(sinyal?.aborted).toBe(false);
    expect((await post(YOL)).status).toBe(200);
    expect(sinyal?.aborted).toBe(true);
    expect(await sonuc).toBe("bitti");
  });

  it("dinlenen_kesif_409: iptal edilecek iş yoksa 409", async () => {
    const r = await post(YOL);
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ hata: "iptal edilecek süren ya da sıradaki keşif yok" });
  });

  it("başka etiketli iş iptal edilmez", async () => {
    const baska = sira.ekle("kesif:k-baskakimli", sonsuz);
    const sonuc = baska.catch(() => "bitti");
    expect((await post(YOL)).status).toBe(409);
    expect(sira.calisan()).toBe("kesif:k-baskakimli");
    sira.iptal("kesif:k-baskakimli");
    await sonuc;
  });

  it("olmayan_404_gecersiz_400", async () => {
    expect((await post("/api/kesif/k-yokyokyokk/iptal")).status).toBe(404);
    expect((await post("/api/kesif/..%2Fx/iptal")).status).toBe(400);
    expect((await post("/api/kesif/BÜYÜK/iptal")).status).toBe(400);
  });

  it("xarayuz_yok_403", async () => {
    expect((await post(YOL, undefined, { xarayuz: false })).status).toBe(403);
  });

  it("durum_kilit_nedeni", async () => {
    kilitli = false;
    kilitNedeni = null;
    expect(((await (await ist("/api/durum")).json()) as { kilit_nedeni: unknown }).kilit_nedeni).toBeNull();
    kilitli = true;
    kilitNedeni = "ajan bin/kontrol.py'ye dokundu";
    expect(((await (await ist("/api/durum")).json()) as { kilit_nedeni: unknown }).kilit_nedeni).toBe("ajan bin/kontrol.py'ye dokundu");
    kilitNedeni = null;
  });

  it("kilitliyken_post_iletisi", async () => {
    kilitli = true;
    const r = await post(YOL);
    expect(r.status).toBe(423);
    expect(((await r.json()) as { hata: string }).hata).toBe(KILIT_ILETISI);
  });

  it("kilitliyken_423", async () => {
    kilitli = true;
    expect((await post(YOL)).status).toBe(423);
  });
});

describe("medya", () => {
  const ICERIK = Buffer.from("0123456789abcdefghijklmnopqrstuvwxyz");
  const KAREIC = Buffer.from("jpeg-kareler-baytlari");
  const KANCAIC = Buffer.from("jpeg-kanca-baytlari");
  let paket: string;
  let kayit: IsKaydi;

  const yaz = (yol: string, ic: Buffer): void => {
    fs.mkdirSync(path.dirname(yol), { recursive: true });
    fs.writeFileSync(yol, ic);
  };
  const kur = (ek: Record<string, unknown> = {}): void => {
    kayit = { ...isKaydi("x"), asama: "bitti", durum: "bitti", paket, ...ek } as unknown as IsKaydi;
    is.oku.mockImplementation((ad: string) => (ad === "x" ? kayit : null));
  };
  const baytlar = async (r: Response): Promise<Buffer> => Buffer.from(await r.arrayBuffer());

  beforeEach(() => {
    paket = path.join(k.inceleme, "2026-01-01-x");
    yaz(path.join(paket, "x.mp4"), ICERIK);
    yaz(path.join(paket, "x-paylas.mp4"), Buffer.from("paylas-baytlari"));
    yaz(path.join(paket, "kontrol", "kareler.jpg"), KAREIC);
    yaz(path.join(paket, "kontrol", "kanca-3sn.jpg"), KANCAIC);
    kur();
  });

  it("anahtar_dosya_eslemesi", async () => {
    const beklenen: [string, string, Buffer][] = [
      ["video", "video/mp4", ICERIK],
      ["paylas", "video/mp4", Buffer.from("paylas-baytlari")],
      ["kareler", "image/jpeg", KAREIC],
      ["kanca", "image/jpeg", KANCAIC],
    ];
    for (const [anahtar, tur, ic] of beklenen) {
      const r = await ist(`/api/is/x/medya/${anahtar}`);
      expect(r.status, anahtar).toBe(200);
      expect(r.headers.get("content-type")).toBe(tur);
      expect((await baytlar(r)).equals(ic), anahtar).toBe(true);
    }
  });

  it("son kare bitmiş işte de iş dizininden sunulur ve eksikse 404 döner", async () => {
    const yol = "/api/is/x/medya/son-kare";
    fs.mkdirSync(path.join(k.isler, "x"), { recursive: true });
    expect((await ist(yol)).status).toBe(404);
    yaz(path.join(k.isler, "x", "ara", "cekim", "son-kare.jpg"), KAREIC);
    const r = await ist(yol);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/jpeg");
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await baytlar(r)).toEqual(KAREIC);
  });

  it("ön koşu son karesini asıl iş dizinine taşınana kadar kendi dizininden verir", async () => {
    const klon = { ...k, isler: path.join(path.dirname(k.isler), "on-kosu", "isler") };
    yaz(path.join(klon.isler, "x", "ara", "cekim", "son-kare.jpg"), KAREIC);
    yayin.onKosuKokunuIsaretle(klon);
    const zaman = new Date();
    yayin.canliIsOlayi(klon, "x", {
      tur: "motor", adim: "kur", ileti: "son kare",
      ek: { cesit: "son_kare", medya_anahtari: "son-kare", uretim_zamani: zaman.toISOString() },
    }, zaman);
    const yol = "/api/is/x/medya/son-kare";
    expect(await baytlar(await ist(yol))).toEqual(KAREIC);
    yayin.onKosuKaresiniBirak(klon, "x");
    expect((await ist(yol)).status).toBe(404);
  });

  it("son kare açılırken atomik değişirse yeni JPEG'i okur", async () => {
    const kare = path.join(k.isler, "x", "ara", "cekim", "son-kare.jpg");
    const gecici = kare + ".tmp";
    yaz(kare, KAREIC);
    yaz(gecici, KANCAIC);
    const durum = fs.fstatSync;
    const izle = vi.spyOn(fs, "fstatSync").mockImplementationOnce((fd) => {
      fs.renameSync(gecici, kare);
      return durum(fd);
    });
    try {
      const r = await ist("/api/is/x/medya/son-kare");
      expect(r.status).toBe(200);
      expect(await baytlar(r)).toEqual(KANCAIC);
    } finally {
      izle.mockRestore();
    }
  });

  it("serbest_yol_yok", async () => {
    for (const anahtar of ["..%2Fis.json", "KONTROL.md", "video.mp4"]) {
      expect((await ist(`/api/is/x/medya/${anahtar}`)).status, anahtar).toBe(404);
    }
    expect((await ist("/api/is/..%2Fx/medya/video")).status).toBe(400);
  });

  it("paketten_once_kareler_is_dizininden", async () => {
    yaz(path.join(k.isler, "x", "kontrol", "kareler.jpg"), KAREIC);
    kur({ durum: "hata", paket: null });
    const r = await ist("/api/is/x/medya/kareler");
    expect(r.status).toBe(200);
    expect((await baytlar(r)).equals(KAREIC)).toBe(true);
    expect((await ist("/api/is/x/medya/video")).status).toBe(404);
  });

  it("sembolik_bag_reddedilir", async () => {
    const hedef = path.join(k.depo, "gizli.mp4");
    fs.writeFileSync(hedef, "GIZLI-ICERIK");
    fs.rmSync(path.join(paket, "x.mp4"));
    fs.symlinkSync(hedef, path.join(paket, "x.mp4"));
    const r = await ist("/api/is/x/medya/video");
    expect(r.status).toBe(422);
    expect(await r.text()).not.toContain("GIZLI-ICERIK");
  });

  it("sert_bag_reddedilir", async () => {
    fs.linkSync(path.join(paket, "x.mp4"), path.join(k.depo, "ikinci.mp4"));
    expect((await ist("/api/is/x/medya/video")).status).toBe(422);
  });

  it("ara_dizin_bag_reddedilir", async () => {
    const baska = path.join(k.depo, "baska");
    yaz(path.join(baska, "kareler.jpg"), Buffer.from("BASKA"));
    fs.mkdirSync(path.join(k.isler, "x"), { recursive: true });
    fs.symlinkSync(baska, path.join(k.isler, "x", "kontrol"));
    kur({ durum: "hata", paket: null });
    const r = await ist("/api/is/x/medya/kareler");
    expect(r.status).toBe(422);
    expect(await r.text()).not.toContain("BASKA");
  });

  it("baglanti_dongusu_422_is_medyasi", async () => {
    fs.mkdirSync(path.join(k.isler, "x"), { recursive: true });
    fs.symlinkSync(path.join(k.isler, "x", "kontrol"), path.join(k.isler, "x", "kontrol")); // ELOOP
    kur({ durum: "hata", paket: null });
    expect((await ist("/api/is/x/medya/kareler")).status).toBe(422);
  });

  it("paket_inceleme_disinda_reddedilir", async () => {
    const dis = path.join(k.depo, "dis-paket");
    yaz(path.join(dis, "x.mp4"), ICERIK);
    kur({ paket: dis });
    expect((await ist("/api/is/x/medya/video")).status).toBe(422);
    kur({ paket: k.inceleme });
    expect((await ist("/api/is/x/medya/video")).status).toBe(422);
  });

  it("range", async () => {
    const boyut = ICERIK.length;
    const a = await ist("/api/is/x/medya/video", { baslik: { Range: "bytes=0-9" } });
    expect(a.status).toBe(206);
    expect(a.headers.get("content-range")).toBe(`bytes 0-9/${boyut}`);
    expect(a.headers.get("content-length")).toBe("10");
    expect(a.headers.get("accept-ranges")).toBe("bytes");
    expect((await baytlar(a)).equals(ICERIK.subarray(0, 10))).toBe(true);

    const b = await ist("/api/is/x/medya/video", { baslik: { Range: "bytes=-5" } });
    expect(b.status).toBe(206);
    expect(b.headers.get("accept-ranges")).toBe("bytes");
    expect((await baytlar(b)).equals(ICERIK.subarray(boyut - 5))).toBe(true);

    const c = await ist("/api/is/x/medya/video", { baslik: { Range: `bytes=${boyut}-` } });
    expect(c.status).toBe(416);
    expect(c.headers.get("content-range")).toBe(`bytes */${boyut}`);
    expect(c.headers.get("accept-ranges")).toBe("bytes");

    for (const bozuk of ["bytes=0-1,4-5", "bytes=abc", "bytes=5-2"]) {
      const d = await ist("/api/is/x/medya/video", { baslik: { Range: bozuk } });
      expect(d.status, bozuk).toBe(200);
      expect(d.headers.get("accept-ranges")).toBe("bytes");
      expect((await baytlar(d)).equals(ICERIK), bozuk).toBe(true);
    }
    const e = await ist("/api/is/x/medya/video");
    expect(e.headers.get("accept-ranges")).toBe("bytes");
  });

  it("cerezsiz_403_head_405", async () => {
    expect((await ist("/api/is/x/medya/video", { cerez: null })).status).toBe(403);
    expect((await ist("/api/is/x/medya/video", { method: "HEAD" })).status).toBe(405);
  });
});

// Ürün kodunda sahte kip yok: bu dosyadaki kurulumlar sahte ajanı `o.ajan` ile enjekte eder; gerçek-ajan yolu `uygulamaKurHam` ile sınanır.
const uygulamaKur = (o: UygulamaOrtami) => uygulamaKurHam({ ...o, ajan: o.ajan ?? kayitliSahteAjan() });

describe("uygulamaKur", () => {
  function ortam(t: string): Record<string, string> {
    const kok = (a: string): string => path.join(t, a);
    const depoYolu = (a: string): string => path.join(kok("depo"), a);
    return {
      ARAYUZ_TEST: "1",
      MOTOR_DEPO: kok("depo"),
      MOTOR_ISLER: depoYolu("isler"),
      MOTOR_KUYRUK: depoYolu("kuyruk"),
      MOTOR_INCELEME: depoYolu("inceleme"),
      MOTOR_KESIF: depoYolu("kesif"),
      MOTOR_ISLENEN: depoYolu("islenen.jsonl"),
      HOME: "/h",
    };
  }
  function kokKur(): string {
    const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "uygulama-")));
    for (const d of ["isler", "kuyruk", "inceleme", "kesif"]) fs.mkdirSync(path.join(t, "depo", d), { recursive: true });
    kesitKanaliYaz(path.join(t, "depo"));
    fs.writeFileSync(
      path.join(t, "depo", "ayar.json"),
      JSON.stringify({
        turler: {
          gizem: { ad: "Gizem", aciklama: "Gizemler", sorgular: ["{oyun} mystery"], gun: null, uretilebilir: true },
          "easter-egg": { ad: "Easter egg", aciklama: "Göndermeler", gun: null, uretilebilir: true },
        },
        kara_liste: { spoiler: ["spoiler"], ciplak: [], supheli: [] },
      }),
    );
    return t;
  }
  const GERCEK_AYAR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "ayar.json");
  function ajanAyariYaz(t: string, degistir: (a: Record<string, unknown>) => void): void {
    const ham = JSON.parse(fs.readFileSync(GERCEK_AYAR, "utf8")) as Record<string, unknown>;
    degistir(ham);
    fs.writeFileSync(path.join(t, "depo", "ayar.json"), JSON.stringify(ham));
  }

  it("gercek_ayar_gecerli: depodaki ayar.json ajan bölümü şemayla ayrışır", () => {
    const ham = JSON.parse(fs.readFileSync(GERCEK_AYAR, "utf8")) as { ajan: unknown };
    const s = AjanAyariSemasi.parse(ham.ajan);
    expect(s.sinirlar.kurgu_bak.sure_sn).toBe(300);
    expect(s.sinirlar.yayin_oner.sure_sn).toBe(120);
    expect(s.sinirlar).toMatchObject({
      bid_oner: { sure_sn: 180 }, bid_arastirma: { sure_sn: 180 }, bid_seri: { sure_sn: 120 },
      bid_stil: { sure_sn: 120 }, bid_sahne: { sure_sn: 180 }, bid_metin: { sure_sn: 120 },
      pa_arastirma: { sure_sn: 180 }, pa_stil: { sure_sn: 120 }, pa_metin: { sure_sn: 120 }, pa_dogrula: { sure_sn: 180 },
    });
    expect(Object.keys(s.sinirlar)).toHaveLength(21);
  });

  it("ajan_bolumu_yoksa_enjekte_ajanla_acilir: ajan bölümü silinmişse enjekte (test) ajanıyla açılır", () => {
    const t = kokKur();
    ajanAyariYaz(t, (a) => delete a.ajan);
    const u = uygulamaKur({ env: ortam(t), diskBosGb: () => 9 });
    expect(u.port).toBe(4317);
    u.birak();
  });

  it("ajan_bozuksa_reddedilir: azami_tur 0 geçersizdir", () => {
    const t = kokKur();
    ajanAyariYaz(t, (a) => {
      ((a.ajan as { sinirlar: { tur: { azami_tur: number } } }).sinirlar.tur.azami_tur = 0);
    });
    expect(() => uygulamaKur({ env: ortam(t), diskBosGb: () => 9 })).toThrow("ayar.json biçimi geçersiz (ajan)");
  });

  it("bilinmeyen_asama_reddedilir", () => {
    const t = kokKur();
    ajanAyariYaz(t, (a) => {
      ((a.ajan as { sinirlar: Record<string, unknown> }).sinirlar.hayali = { azami_tur: 1, sure_sn: 10, butce_usd: 1 });
    });
    expect(() => uygulamaKur({ env: ortam(t), diskBosGb: () => 9 })).toThrow("ayar.json biçimi geçersiz (ajan)");
  });

  const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  it("motor satırları yalnız sunucunun kendi motor adımında, iş olayı olarak yazılır (ad'sız komut atılır)", async () => {
    const t = kokKur();
    fs.mkdirSync(path.join(t, "depo", "isler", "x"), { recursive: true });
    const calistirici: Calistirici = async (_komut, _arg, s) => {
      s.satir?.("out", "bir");
      s.satir?.("err", "iki");
      return { kod: 0, out: "", err: "" };
    };
    const u = uygulamaKur({ env: ortam(t), diskBosGb: () => 9, calistirici });
    await u.motor.muzikGecici("x");
    const motorOlaylari = olaylariOku(u.k, "x").filter((o) => o.tur === "motor");
    expect(motorOlaylari.map((o) => o.ileti)).toEqual(["bir", "iki"]);
    // `is` verilmeyen komut (onayla) satırları olay üretmez.
    await u.motor.onayla("aday-1");
    expect(olaylariOku(u.k, "x").filter((o) => o.tur === "motor")).toHaveLength(2);
  });

  it("başlangıçta calisiyor iş yarida olur; özet yalnız sayı verir", () => {
    const t = kokKur();
    const kk = { depo: path.join(t, "depo"), isler: path.join(t, "depo", "isler"), kuyruk: path.join(t, "depo", "kuyruk"), inceleme: path.join(t, "depo", "inceleme"), kesif: path.join(t, "depo", "kesif"), islenen: path.join(t, "depo", "islenen.jsonl") };
    const kayit = { ...isKaydi(), durum: "calisiyor", oyun: OYUN, tur: "gizem", kesif: "k-x", adimlar: { onay: "bitti", topla: "suruyor", metin: "bekliyor", seslendir: "bekliyor", sik: "bekliyor", zaman: "bekliyor", muzik: "bekliyor", kurgu: "bekliyor", kur: "bekliyor", kontrol: "bekliyor", paket: "bekliyor", temizlik: "bekliyor" }, asama: "hazirlik", onayli_metin_sha: null, cekimler_sha: null, metin_uyarilari: [], geri_donus_nedeni: null, kare_uyarilari: [], oturum: null, kontrol_turu: 0, hata: null, olusturma: "2026-01-01T00:00:00.000Z", paket: null } as unknown as IsKaydi;
    isYaz(kk, "yarim", kayit);
    const u = uygulamaKur({ env: ortam(t), diskBosGb: () => 9 });
    expect(isOku(kk, "yarim")?.durum).toBe("yarida");
    expect(u.ozet).toEqual({ isler: 1, kesifler: 0, okunamayan: 0 });
    expect(u.port).toBe(4317);
    expect(u.oturum.tekKullanimlik).toMatch(/^[0-9a-f]{64}$/);
  });

  it("ARAYUZ_AJAN gercek iken test kipinde reddedilir", async () => {
    const t = kokKur();
    await expect(uygulamaKurHam({ env: { ...ortam(t), ARAYUZ_AJAN: "gercek" } })).rejects.toThrow("test kipinde gerçek ajan başlatılamaz");
  });

  it("gercek_kilit_almadan_reddedilir", async () => {
    const t = kokKur();
    const onKosul = { platform: "linux", varMi: () => true, jetonOku: async () => "j" };
    const env = { ...ortam(t), ARAYUZ_AJAN: "gercek" };
    delete (env as Record<string, string | undefined>).ARAYUZ_TEST;
    const eski = process.env.ARAYUZ_TEST;
    delete process.env.ARAYUZ_TEST;
    try {
      await expect(uygulamaKurHam({ env, onKosul })).rejects.toThrow("yalnız macOS'ta");
    } finally {
      if (eski !== undefined) process.env.ARAYUZ_TEST = eski;
    }
    expect(fs.existsSync(path.join(t, "depo", "isler", ".arayuz.kilit"))).toBe(false);
  });

  it("gercek_ayar_ajansiz_reddedilir (kilit bırakılmaz)", async () => {
    const t = kokKur();
    const env = { ...ortam(t), ARAYUZ_AJAN: "gercek" };
    delete (env as Record<string, string | undefined>).ARAYUZ_TEST;
    const eski = process.env.ARAYUZ_TEST;
    delete process.env.ARAYUZ_TEST;
    try {
      await expect(uygulamaKurHam({ env, onKosul: { platform: "darwin", varMi: () => true, jetonOku: async () => "j" } })).rejects.toThrow("ayar.json > ajan gerekli (gerçek ajan)");
    } finally {
      if (eski !== undefined) process.env.ARAYUZ_TEST = eski;
    }
    expect(fs.existsSync(path.join(t, "depo", "isler", ".arayuz.kilit"))).toBe(false);
  });

  it("enjekte_ajanla_modeller_ucu", async () => {
    const t = kokKur();
    const u = uygulamaKur({ env: ortam(t), diskBosGb: () => 9 });
    const host = { Host: `127.0.0.1:${u.port}` };
    const giris = await u.app.request("/api/oturum", { method: "POST", headers: { ...host, "X-Arayuz": "1", "Content-Type": "application/json" }, body: JSON.stringify({ belirtec: u.oturum.tekKullanimlik }) });
    const cerez = /arayuz_oturum=([0-9a-f]{64})/.exec(giris.headers.get("set-cookie") ?? "")![1]!;
    const r = await u.app.request("/api/ajan/modeller", { headers: { ...host, Cookie: `arayuz_oturum=${cerez}` } });
    expect(r.status).toBe(200);
    u.birak();
  });

  it("ikinci örnek aynı köklerde başlamaz ve hiçbir işin durumunu değiştirmez; ölü pid'li kilit yenilenir", () => {
    const t = kokKur();
    const kk = { depo: path.join(t, "depo"), isler: path.join(t, "depo", "isler"), kuyruk: path.join(t, "depo", "kuyruk"), inceleme: path.join(t, "depo", "inceleme"), kesif: path.join(t, "depo", "kesif"), islenen: path.join(t, "depo", "islenen.jsonl") };
    const u = uygulamaKur({ env: ortam(t), diskBosGb: () => 9 });
    const calisan = { ...isKaydi(), durum: "calisiyor", oyun: OYUN, adimlar: { onay: "bitti", topla: "suruyor", metin: "bekliyor", seslendir: "bekliyor", sik: "bekliyor", zaman: "bekliyor", muzik: "bekliyor", kurgu: "bekliyor", kur: "bekliyor", kontrol: "bekliyor", paket: "bekliyor", temizlik: "bekliyor" }, asama: "hazirlik", cekimler_sha: null, metin_uyarilari: [], geri_donus_nedeni: null, kare_uyarilari: [], oturum: null, kontrol_turu: 0, hata: null, olusturma: "2026-01-01T00:00:00.000Z", paket: null } as unknown as IsKaydi;
    isYaz(kk, "canli", calisan);
    expect(() => uygulamaKur({ env: ortam(t), diskBosGb: () => 9 })).toThrow(`sunucu zaten çalışıyor (pid ${process.pid})`);
    expect(isOku(kk, "canli")?.durum).toBe("calisiyor");
    u.birak();
    expect(fs.existsSync(path.join(kk.isler, ".arayuz.kilit"))).toBe(false);
    // ölü pid
    fs.writeFileSync(path.join(kk.isler, ".arayuz.kilit"), "999999999");
    const v = uygulamaKur({ env: ortam(t), diskBosGb: () => 9 });
    expect(fs.readFileSync(path.join(kk.isler, ".arayuz.kilit"), "utf8").trim()).toBe(String(process.pid));
    expect(isOku(kk, "canli")?.durum).toBe("yarida");
    v.birak();
  });

  it("tek örnek kilidi: boş/bozuk içerik KORUNUR (silinmez), ölü pid yenilenir, hata kilit yolunu söyler, yarışta tek kazanan", () => {
    const t = kokKur();
    const kk = { depo: path.join(t, "depo"), isler: path.join(t, "depo", "isler"), kuyruk: path.join(t, "depo", "kuyruk"), inceleme: path.join(t, "depo", "inceleme"), kesif: path.join(t, "depo", "kesif"), islenen: path.join(t, "depo", "islenen.jsonl") };
    const yol = path.join(kk.isler, ".arayuz.kilit");
    for (const icerik of ["", "  \n", "abc", "-5", "12abc"]) {
      fs.writeFileSync(yol, icerik);
      expect(() => kilitAl(kk), JSON.stringify(icerik)).toThrow(yol);
      expect(fs.readFileSync(yol, "utf8")).toBe(icerik);
    }
    fs.unlinkSync(yol);
    const a = kilitAl(kk);
    expect(fs.readFileSync(yol, "utf8")).toBe(String(process.pid));
    expect(() => kilitAl(kk)).toThrow(`sunucu zaten çalışıyor (pid ${process.pid}): ${yol}`);
    a();
    // ölü pid: yenilenir; yeniden okuma farklı pid gösterirse (araya biri girdi) alınmaz
    fs.writeFileSync(yol, "999999999");
    let girdi = false;
    expect(() =>
      kilitAl(kk, () => {
        if (!girdi) {
          girdi = true;
          fs.writeFileSync(yol, "888888888"); // başkası kilidi aldı
        }
      }),
    ).toThrow(yol);
    expect(fs.readFileSync(yol, "utf8")).toBe("888888888");
    fs.writeFileSync(yol, "999999999");
    const b = kilitAl(kk);
    expect(fs.readFileSync(yol, "utf8")).toBe(String(process.pid));
    b();
    expect(fs.readdirSync(kk.isler).filter((d) => d.startsWith(".arayuz.kilit"))).toEqual([]); // geçici dosya kalmaz
    // yarış: iki deneme, tek kazanan
    const sonuclar = [0, 1].map(() => {
      try {
        return kilitAl(kk);
      } catch {
        return null;
      }
    });
    expect(sonuclar.filter((x) => x !== null)).toHaveLength(1);
    sonuclar.forEach((x) => x?.());
  });

  describe("tek örnek kilidi: gerçek süreçler", () => {
    const YARDIMCI = path.join(path.dirname(fileURLToPath(import.meta.url)), "yardimci", "kilit-dene.ts");
    const ARAYUZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

    // Hepsi aynı anda denesin: her çocuk açılışı (tsx) bitince "hazir" yazar ve başla dosyası oluşana kadar bekler;
    // ebeveyn hepsi hazır olunca dosyayı oluşturur (sabit bekleme yok: yüklü makinede tsx açılışı ne kadar sürerse sürsün yarış gerçek kalır).
    function calistir(isler: string, adet: number): Promise<string[]> {
      const basla = path.join(fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "kilit-basla-")), "basla");
      let hazir = 0;
      let hepsiHazir: () => void = () => undefined;
      const hazirSozu = new Promise<void>((c) => (hepsiHazir = c));
      const sonuclar = Array.from({ length: adet }, () =>
        new Promise<string>((coz, red) => {
          const c = spawn(process.execPath, ["--import", "tsx", YARDIMCI, isler, basla], { cwd: ARAYUZ, env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "" } });
          let cikti = "";
          let hazirSayildi = false;
          c.stdout.on("data", (d: Buffer) => {
            cikti += d.toString();
            if (!hazirSayildi && cikti.includes("hazir")) {
              hazirSayildi = true;
              if (++hazir === adet) hepsiHazir();
            }
          });
          c.on("error", red);
          c.on("close", () => coz(cikti.replace("hazir", "").trim()));
        }),
      );
      void hazirSozu.then(() => fs.writeFileSync(basla, "1"));
      return Promise.all(sonuclar).finally(() => fs.rmSync(path.dirname(basla), { recursive: true, force: true }));
    }

    async function oluPid(): Promise<number> {
      const c = spawn(process.execPath, ["-e", ""]);
      const pid = c.pid!;
      await new Promise((r) => c.on("close", r));
      return pid;
    }

    const kalan = (isler: string): string[] => fs.readdirSync(isler).filter((d) => d.startsWith(".arayuz.kilit"));

    it("taze kilitte 8 süreç: tam bir kazanan; geçici/kırıcı dosya kalmaz", { timeout: 30_000 }, async () => {
      const isler = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "kilit-taze-"));
      const sonuc = await calistir(isler, 8);
      expect(sonuc.filter((x) => x === "kazandi")).toHaveLength(1);
      expect(sonuc.filter((x) => x === "reddedildi")).toHaveLength(7);
      expect(kalan(isler)).toEqual([]);
    });

    it("bayat (ölü pid) kilitte 8 süreç x 5 tur: her turda tam bir kazanan", { timeout: 60_000 }, async () => {
      for (let tur = 0; tur < 5; tur++) {
        const isler = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "kilit-bayat-"));
        fs.writeFileSync(path.join(isler, ".arayuz.kilit"), String(await oluPid()));
        const sonuc = await calistir(isler, 8);
        expect(sonuc.filter((x) => x === "kazandi"), `tur ${tur}: ${sonuc.join(",")}`).toHaveLength(1);
        expect(sonuc.filter((x) => x === "reddedildi")).toHaveLength(7);
        expect(kalan(isler)).toEqual([]);
      }
    });
  });

  it("bütünlük kilidi kalıcıdır: işaret yazılır, yeni uygulamaKur yolu söyleyerek reddeder; işaret silinince açılır", () => {
    const t = kokKur();
    const u = uygulamaKur({ env: ortam(t), diskBosGb: () => 9 });
    u.butunluk.kilitle("ajan bin/kontrol.py'ye dokundu");
    u.birak();
    const isaret = path.join(t, "depo", "isler", ".arayuz.kilitli");
    expect(JSON.parse(fs.readFileSync(isaret, "utf8"))).toMatchObject({ neden: "ajan bin/kontrol.py'ye dokundu" });
    expect(() => uygulamaKur({ env: ortam(t), diskBosGb: () => 9 })).toThrow(
      `sunucu kilitliydi: ajan bin/kontrol.py'ye dokundu — ${isaret} dosyasını incele, sil, sonra aç`,
    );
    expect(fs.existsSync(path.join(t, "depo", "isler", ".arayuz.kilit"))).toBe(false); // reddeden başlangıç tek örnek kilidini bırakır
    fs.rmSync(isaret);
    const v = uygulamaKur({ env: ortam(t), diskBosGb: () => 9 });
    v.birak();
  });

  it("kapat: çalışan motor adımı iptal edilir, bekleyen hiç başlamaz, süreç grubu yok olur, kilit bırakılır", async () => {
    const t = kokKur();
    const pidDosyasi = path.join(t, "uyu.pid");
    const uyu = path.resolve(import.meta.dirname, "sahte-motor", "uyu.sh");
    const calistirici = (_k: string, _a: string[], s: Parameters<Calistirici>[2]) =>
      gercekCalistirici(uyu, [pidDosyasi], { ...s, basladi: (p) => (sunucuPgidleri.push(p), s.basladi?.(p)) }); // test düşse de afterEach grubu öldürür
    const u = uygulamaKur({ env: ortam(t), calistirici, diskBosGb: () => 9 });
    const motor = new Motor(u.k, calistirici, { HOME: "/h" });
    let ikinciCalisti = false;
    const uzun = u.sira.ekle("is:uzun", (sinyal) => motor.kur("uzun", sinyal)).catch((h: unknown) => h);
    const ikinci = u.sira.ekle("is:ikinci", async () => void (ikinciCalisti = true)).catch((h: unknown) => h);
    const pid = Number((await dosyaIcerigiBekle(pidDosyasi, (y) => fs.readFileSync(y, "utf8"))).trim()); // dosya var ama henüz boş olabilir
    expect(pid).toBeGreaterThan(1);
    await u.kapat();
    expect((await uzun) as Error).toMatchObject({ name: "AbortError" });
    expect(await ikinci).toBeInstanceOf(Cakisma);
    expect(ikinciCalisti).toBe(false);
    await kosulBekle(() => {
      try {
        process.kill(-pid, 0);
        return false;
      } catch (e) {
        return (e as NodeJS.ErrnoException).code === "ESRCH";
      }
    });
    expect(() => process.kill(-pid, 0)).toThrow(/ESRCH/);
    expect(u.sira.calisan()).toBeNull();
    expect(fs.existsSync(path.join(t, "depo", "isler", ".arayuz.kilit"))).toBe(false);
    await u.kapat(); // ikinci çağrı zararsız
  }, 20000);

  it("kurulum hatasında kilit bırakılır", () => {
    const t = kokKur();
    fs.rmSync(path.join(t, "depo", "kuyruk"), { recursive: true });
    fs.mkdirSync(path.join(t, "hedef"));
    fs.symlinkSync(path.join(t, "hedef"), path.join(t, "depo", "kuyruk")); // Butunluk kurulumu kilitten sonra hata verir
    expect(() => uygulamaKur({ env: ortam(t) })).toThrow("sembolik");
    expect(fs.existsSync(path.join(t, "depo", "isler", ".arayuz.kilit"))).toBe(false);
  });

  it("gerçek akışlarla kimliği doğrulanmış POST /api/kesif -> GET /api/kesif/:kimlik gidiş dönüş", async () => {
    const t = kokKur();
    const kuyrukDizini = path.join(t, "depo", "kuyruk", "rdr2");
    const calistirici = async (_c: string, arg: string[]) => {
      const tamam = (out: string) => ({ kod: 0, out, err: "" });
      if (arg[0] === "kimlik") return tamam(JSON.stringify({ oyun_slug: "rdr2", varsayilan: false, kuyruk_dizini: kuyrukDizini }) + "\n");
      return { kod: 2, out: "", err: `beklenmeyen: ${slug(arg[0] ?? "")}` };
    };
    const u = uygulamaKur({ env: ortam(t), calistirici, diskBosGb: () => 9 });
    const host = { Host: `127.0.0.1:${u.port}` };
    expect((await u.app.request("/api/durum", { headers: host })).status).toBe(403);
    const giris = await u.app.request("/api/oturum", { method: "POST", headers: { ...host, "Content-Type": "application/json", "X-Arayuz": "1" }, body: JSON.stringify({ belirtec: u.oturum.tekKullanimlik }) });
    expect(giris.status).toBe(200);
    const cerez = /arayuz_oturum=([0-9a-f]{64})/.exec(giris.headers.get("set-cookie") ?? "")![1]!;
    const baslik = { ...host, Cookie: `arayuz_oturum=${cerez}`, "Content-Type": "application/json", "X-Arayuz": "1" };
    const p = await u.app.request("/api/kesif", { method: "POST", headers: baslik, body: JSON.stringify({ oyun_adi: "Red Dead Redemption 2" }) });
    expect(p.status).toBe(202);
    const { kimlik } = (await p.json()) as { kimlik: string };
    await u.sira.bosalt();
    const g = await u.app.request(`/api/kesif/${kimlik}`, { headers: baslik });
    expect(g.status).toBe(200);
    const kayit = (await g.json()) as Kesif;
    expect(kayit).toMatchObject({ kimlik, durum: "tur_bekliyor", oyun: { kisa_ad: "RDR2" } });
    const d = (await (await u.app.request("/api/durum", { headers: baslik })).json()) as { kesifler: { kimlik: string }[]; disk_bos_gb: number };
    expect(d.kesifler.map((x) => x.kimlik)).toEqual([kimlik]);
    expect(d).toMatchObject({ disk_bos_gb: 9 });
    expect(d).not.toHaveProperty("ajan");
    const tur = (await (await u.app.request("/api/turler", { headers: baslik })).json()) as { anahtar: string }[];
    expect(tur.map((x) => x.anahtar)).toEqual(["gizem", "easter-egg"]);
  });
});

describe("ajan modelleri", () => {
  const OPUS = "claude-opus-5-5";
  const HAIKU = "claude-haiku-5-5";

  it("get_200", async () => {
    const r = await ist("/api/ajan/modeller");
    expect(r.status).toBe(200);
    const d = (await r.json()) as { modeller: unknown[]; genel: string; asamalar: Record<string, unknown>; asama_adlari: Record<string, string>; gecerli: Record<string, string> };
    expect(d.genel).toBe(OPUS);
    expect(d.modeller).toHaveLength(3);
    expect(d.asamalar).toMatchObject({ bid_oner: null, bid_arastirma: null, bid_seri: null, bid_stil: null, bid_sahne: null, bid_metin: null });
    expect(d.asamalar).toMatchObject({ pa_arastirma: null, pa_stil: null, pa_metin: null, pa_dogrula: null });
    expect(Object.keys(d.asamalar)).toHaveLength(21);
    expect(d.asama_adlari.kurgu_bak).toBe("Son bakış");
    expect(d.gecerli.metin).toBe(OPUS);
  });

  it("post_200_yeni_durum", async () => {
    const r = await post("/api/ajan/modeller", { genel: "claude-sonnet-5-5", asamalar: { metin_denetle: HAIKU } });
    expect(r.status).toBe(200);
    const d = (await r.json()) as { genel: string; asamalar: Record<string, string | null>; gecerli: Record<string, string> };
    expect(d.genel).toBe("claude-sonnet-5-5");
    expect(d.asamalar.metin_denetle).toBe(HAIKU);
    expect(d.gecerli.metin_denetle).toBe(HAIKU);
    expect(d.gecerli.metin).toBe("claude-sonnet-5-5");
    expect(((await (await ist("/api/ajan/modeller")).json()) as { genel: string }).genel).toBe("claude-sonnet-5-5");
    expect(JSON.parse(fs.readFileSync(path.join(k.isler, ".arayuz-ajan.json"), "utf8")).genel).toBe("claude-sonnet-5-5");
  });

  it("post_bilinmeyen_400", async () => {
    expect((await post("/api/ajan/modeller", { genel: "gpt-5" })).status).toBe(400);
    expect((await post("/api/ajan/modeller", { asamalar: { render: HAIKU } })).status).toBe(400);
    expect((await post("/api/ajan/modeller", { asamalar: { metin: "gpt-5" } })).status).toBe(400);
    expect(modeller.durum().genel).toBe(OPUS);
  });

  it("post_fazla_alan_400", async () => {
    expect((await post("/api/ajan/modeller", { genel: OPUS, ekstra: 1 })).status).toBe(400);
  });

  it("post_xarayuz_yok_403", async () => {
    expect((await post("/api/ajan/modeller", { genel: HAIKU }, { xarayuz: false })).status).toBe(403);
    expect(modeller.durum().genel).toBe(OPUS);
  });

  it("kilitliyken_post_423_get_200", async () => {
    kilitli = true;
    expect((await post("/api/ajan/modeller", { genel: HAIKU })).status).toBe(423);
    expect((await ist("/api/ajan/modeller")).status).toBe(200);
    expect(modeller.durum().genel).toBe(OPUS);
  });

  it("cerezsiz_403", async () => {
    expect((await ist("/api/ajan/modeller", { cerez: null })).status).toBe(403);
    expect((await post("/api/ajan/modeller", { genel: HAIKU }, { cerez: null })).status).toBe(403);
  });
});
