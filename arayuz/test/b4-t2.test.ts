import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { kesitKanaliYaz } from "./yardimci/kanal.js";
import { AjanModelleri } from "../src/ajan-modelleri.js";
import { uygulamaKur } from "../src/ana.js";
import type { Butunluk } from "../src/butunluk.js";
import { metniDondur } from "../src/dondur.js";
import { isOku, isYaz, olaylariOku } from "../src/durum.js";
import { IsAkisi } from "../src/is-akisi.js";
import { Motor } from "../src/motor.js";
import { Oturum } from "../src/oturum.js";
import { OlayYayini, Rezervasyon, Sira } from "../src/sira.js";
import { sunucuyuKur, type KesifArayuzu } from "../src/sunucu.js";
import { IsKaydiSemasi, type IsKaydi } from "../src/tipler.js";
import type { Kokler } from "../src/yollar.js";

const AD = "film";
const PORT = 4318;
const CEREZ = "b2".repeat(32);
const ORNEK = IsKaydiSemasi.parse(JSON.parse(fs.readFileSync(new URL("../ornekler/v3/is.json", import.meta.url), "utf8")).kayit);
const tablo = { ayar: { cikti: "cikti/film.mp4", sure: 3, muzik: { dosya: "ses/muzik.wav", db: -20, ofset: 2, giris_sn: 0.5 } }, cekimler: [{ bas: 0, son: 3 }], kaynaklar: {}, sfx: [{ t: 2, db: -18, dosya: "ses/sfx/m-abcdefghij.wav" }] };
const eskiDosyalar = {
  "ses/muzik.wav": "eski müzik",
  "ses/muzik.json": JSON.stringify({ kimlik: "m-abcdefghij", ad: "Eski", gecici: false }),
  "cekimler.json": JSON.stringify(tablo, null, 1) + "\n",
  "cikti/film.mp4": "eski video",
  "KONTROL.md": "eski kontrol",
  "kontrol/kare-0.2.png": "eski kontrol karesi",
};
const komutlar = [["muzik", "sec", AD, "gecici", "--uzerine-yaz"], ["ses-yeniden", AD], ["kontrol", AD], ["paket", AD, "--tarih", "2025-01-02"]];
const sha = (b: string) => createHash("sha256").update(b).digest("hex");
let kok: string;
let k: Kokler;
let sira: Sira;
let app: ReturnType<typeof sunucuyuKur>;
let argv: string[][];
let kilitli: boolean;
let kontrolKodu: number;
let paketKodu: number;
let motorOncesi: (() => Promise<void>) | undefined;

function yaz(yol: string, metin: string) {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, metin);
}
const isYolu = (alt: string, ad = AD) => path.join(k.isler, ad, alt);
const paketYolu = () => path.join(k.inceleme, "2025-01-02-film");
const oku = (alt: string) => fs.readFileSync(isYolu(alt), "utf8");

function isKur(ad = AD, ek: Partial<IsKaydi> = {}) {
  const onayli_metin_sha = metniDondur(k, ad, "Onaylı metin", []);
  const kayit = { ...ORNEK, paket: paketYolu(), onayli_metin_sha, cekimler_sha: sha(eskiDosyalar["cekimler.json"]), ...ek };
  for (const [alt, metin] of Object.entries(eskiDosyalar)) yaz(isYolu(alt, ad), metin);
  yaz(path.join(paketYolu(), "film.mp4"), "eski paket videosu");
  isYaz(k, ad, kayit);
  return kayit;
}

function iste(yol: string, govde?: unknown) {
  const headers = { Host: `127.0.0.1:${PORT}`, Cookie: `arayuz_oturum=${CEREZ}`, "X-Arayuz": "1", "Content-Type": "application/json" };
  return app.request(`http://127.0.0.1:${PORT}${yol}`, { headers, method: govde === undefined ? "GET" : "POST", body: JSON.stringify(govde) });
}
const degistir = (ek = {}) => iste("/api/is/film/muzik", { muzik: null, ...ek });
async function durum() {
  const r = await iste("/api/is/film/muzik-degisim");
  expect(r.status).toBe(200);
  return r.json();
}
function beklet(etiket: string) {
  let bitir!: () => void;
  void sira.ekle(etiket, () => new Promise<void>((coz) => { bitir = coz; }));
  return () => bitir();
}

beforeEach(() => {
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "b4-t2-")));
  k = { depo: kok, isler: path.join(kok, "isler"), inceleme: path.join(kok, "inceleme"), kuyruk: path.join(kok, "kuyruk"), kesif: path.join(kok, "kesif"), islenen: path.join(kok, "islenen.jsonl") };
  kesitKanaliYaz(k.depo);
  fs.mkdirSync(k.isler);
  sira = new Sira();
  argv = [];
  kilitli = false;
  kontrolKodu = 0;
  paketKodu = 0;
  motorOncesi = undefined;
  const butunluk = { get kilitli() { return kilitli; }, kilitNedeni: null };
  const motor = new Motor(k, async (_komut, arg, sec) => {
    argv.push(arg);
    let out = "";
    switch (arg[0]) {
      case "muzik":
        await motorOncesi?.();
        yaz(isYolu("ses/muzik.wav"), "yeni müzik");
        yaz(isYolu("ses/muzik.json"), JSON.stringify({ gecici: true }));
        break;
      case "ses-yeniden":
        yaz(isYolu("cikti/film.mp4"), "yeni video");
        break;
      case "kontrol":
        yaz(isYolu("KONTROL.md"), "yeni kontrol");
        yaz(isYolu("kontrol/kare-0.2.png"), "yeni kontrol karesi");
        return { kod: kontrolKodu, out, err: "" };
      case "paket": {
        const tarih = arg[2] === "--tarih" ? arg[3]! : "2026-11-27";
        const hedef = path.join(sec.env.MOTOR_INCELEME!, `${tarih}-film`);
        yaz(path.join(hedef, "film.mp4"), "yeni paket videosu");
        yaz(path.join(hedef, "kapak", "kapak-1.jpg"), "yeni kapak");
        const kapak = [{ sira: 1, dosya: "kapak-1.jpg" }];
        yaz(path.join(hedef, "kapak", "kapak.json"), JSON.stringify({ adaylar: kapak }));
        yaz(path.join(hedef, "paket-bilgi.json"), JSON.stringify({ tarih, muzik_gecici: true, kapak }));
        out = hedef + "\n";
        return { kod: paketKodu, out, err: "" };
      }
      default:
        throw new Error(`beklenmeyen komut: ${arg[0]}`);
    }
    return { kod: 0, out, err: "" };
  }, {}, undefined, { kilitli: () => kilitli });
  const yayin = new OlayYayini();
  const is = new IsAkisi({ k, motor, sira, yayin, butunluk: butunluk as Butunluk, rezervasyon: new Rezervasyon(),
    ajan: { calistir: async () => { throw new Error("ajan çağrılmamalı"); } } as never, kesifOku: () => null,
    diskBosGb: () => 10, sureOlcer: () => 10 });
  const degerler = ["a1".repeat(32), CEREZ];
  const oturum = new Oturum(() => degerler.shift()!);
  oturum.degistir("a1".repeat(32));
  app = sunucuyuKur({ k, is, sira, yayin, butunluk, motor, oturum, port: PORT,
    kesif: { listele: () => [] } as unknown as KesifArayuzu, modeller: new AjanModelleri({ isler: k.isler, sira }),
    diskBosGb: () => 10, turler: {} });
});

afterEach(async () => {
  await sira.bosalt();
  fs.rmSync(kok, { recursive: true, force: true });
  fs.rmSync(`${kok}-muzik`, { recursive: true, force: true });
});

it("kaynaklar olmadan sesi değiştirir ve aynı tarihli paketi günceller", async () => {
  const once = isKur(AD, { muzik_secim: { kimlik: "m-abcdefghij" } });
  yaz(path.join(paketYolu(), "inceleme-notu.txt"), "inceleme notu");
  yaz(path.join(paketYolu(), "kapak", "kapak-2.jpg"), "artık kapak");
  yaz(path.join(paketYolu(), "kancalar", "v-1.mp4"), "varyant");
  yaz(isYolu("cikti/film-v-1.mp4", "film-v-1"), "önceki sürümün varyant çıktısı");
  yaz(isYolu("ses/anlatim/ham.mp3", "film-v-1"), "ham ses");
  const medya = "/api/is/film/varyant/v-1/medya/video";
  yaz(isYolu("ara/varyantlar.json"), JSON.stringify({ ogeler: [
    { kimlik: "v-1", kanca: "Look inside GTA 6.", durum: "bitti", sure_sn: 4, kontrol: null, hata: null, medya, olusturma: "2026-11-27T00:00:00Z" },
    { kimlik: "v-2", kanca: "Look inside GTA 6.", durum: "hata", sure_sn: null, kontrol: null, hata: "kontrol", medya: null, olusturma: "2026-11-27T00:00:00Z" },
  ] }));
  expect((await iste(medya)).status).toBe(200);
  expect(await durum()).toEqual({ durum: "yok", hata: null, muzik: null, eskiyecek_varyant: 1 });
  const birak = beklet("baska");
  try {
    expect((await degistir()).status).toBe(202);
    expect(sira.bekleyenler()).toContain("muzik-degisim:film");
    expect(await durum()).toMatchObject({ durum: "sirada", eskiyecek_varyant: 1 });
    expect(argv).toEqual([]);
  } finally {
    birak();
  }
  await sira.bosalt();
  expect(argv).toEqual(komutlar);
  expect(isOku(k, AD)).toMatchObject({ asama: once.asama, durum: once.durum, adimlar: once.adimlar, hata: once.hata, paket: paketYolu(), cekimler_sha: once.cekimler_sha, muzik_secim: { kimlik: null } });
  expect(oku("cekimler.json")).toBe(eskiDosyalar["cekimler.json"]);
  expect(oku("cikti/film.mp4")).toBe("yeni video");
  expect(fs.readFileSync(path.join(paketYolu(), "film.mp4"), "utf8")).toBe("yeni paket videosu");
  expect(fs.existsSync(path.join(paketYolu(), "inceleme-notu.txt"))).toBe(false);
  expect(fs.readdirSync(path.join(paketYolu(), "kapak")).sort()).toEqual(["kapak-1.jpg", "kapak.json"]);
  expect(fs.existsSync(path.join(paketYolu(), "kancalar"))).toBe(false);
  expect(fs.existsSync(isYolu("cikti", "film-v-1"))).toBe(false);
  expect(fs.readFileSync(isYolu("ses/anlatim/ham.mp3", "film-v-1"), "utf8")).toBe("ham ses");
  expect(JSON.parse(oku("ara/varyantlar.json")).ogeler).toMatchObject([
    { durum: "eski", hata: "ana video değişti", medya: null }, { durum: "hata", hata: "kontrol", medya: null },
  ]);
  expect((await iste(medya)).status).toBe(404);
  const { adaylar: kapak } = JSON.parse(fs.readFileSync(path.join(paketYolu(), "kapak", "kapak.json"), "utf8"));
  expect(JSON.parse(fs.readFileSync(path.join(paketYolu(), "paket-bilgi.json"), "utf8"))).toEqual({ tarih: "2025-01-02", muzik_gecici: true, kapak });
  expect(fs.readdirSync(k.inceleme)).toEqual(["2025-01-02-film"]);
  expect(await durum()).toEqual({ durum: "bitti", hata: null, muzik: { gecici: true, ad: null, kimlik: null }, eskiyecek_varyant: 0 });
  expect(olaylariOku(k, AD, 0)).toEqual(expect.arrayContaining([expect.objectContaining({ tur: "motor" })]));
});

it("kontrol düşerse önceki dosyaları, sha değerini ve paketi korur", async () => {
  const once = isKur();
  kontrolKodu = 1;
  expect((await degistir({ db: -12, ofset: 4 })).status).toBe(202);
  await sira.bosalt();
  expect(argv).toEqual(komutlar.slice(0, 3));
  for (const [alt, metin] of Object.entries(eskiDosyalar)) expect(oku(alt)).toBe(metin);
  expect(isOku(k, AD)).toEqual(once);
  expect(fs.readFileSync(path.join(paketYolu(), "film.mp4"), "utf8")).toBe("eski paket videosu");
  expect(await durum()).toMatchObject({ durum: "hata", hata: expect.stringContaining("kontrol") });
  expect(olaylariOku(k, AD, 0)).toEqual(expect.arrayContaining([expect.objectContaining({ tur: "hata" })]));
});

it("yalnız verilen müzik alanını değiştirir ve yeni tablo sha değerini kaydeder", async () => {
  isKur();
  expect((await degistir({ db: -12 })).status).toBe(202);
  await sira.bosalt();
  const yeni = structuredClone(tablo);
  yeni.ayar.muzik.db = -12;
  expect(JSON.parse(oku("cekimler.json"))).toEqual(yeni);
  expect(isOku(k, AD)?.cekimler_sha).toBe(sha(oku("cekimler.json")));
  expect(isOku(k, AD)?.muzik_secim).toEqual({ kimlik: null, db: -12 });
  expect((await degistir({ ofset: 4 })).status).toBe(202);
  await sira.bosalt();
  yeni.ayar.muzik.ofset = 4;
  expect(JSON.parse(oku("cekimler.json"))).toEqual(yeni);
  expect(isOku(k, AD)?.cekimler_sha).toBe(sha(oku("cekimler.json")));
  expect(isOku(k, AD)?.muzik_secim).toEqual({ kimlik: null, ofset: 4 });
});

it.each(["paket öncesi", "iki taşıma arası", "paket yerinde", "kayıt yazıldı", "sonuç tamamlandı", "eski sürüm"])("%s kesintisinden sonra açılışta tutarlı paketi ve işi bırakır", async (asama) => {
  const once = isKur();
  const goruntu = path.join(kok, "kesinti");
  const rename = fs.renameSync;
  const izle = vi.spyOn(fs, "renameSync").mockImplementation((kaynak, hedef) => {
    const eskiTasindi = kaynak === paketYolu() && path.basename(String(hedef)) === "eski";
    const yeniTasindi = hedef === paketYolu() && path.dirname(String(kaynak)).includes(".muzik-degisim-");
    const tamamlandi = path.basename(String(kaynak)) === "niyet.json" && path.basename(String(hedef)) === "bitti.json";
    if ((eskiTasindi && asama === "paket öncesi") || (tamamlandi && asama === "kayıt yazıldı")) kopyala();
    rename(kaynak, hedef);
    if ((eskiTasindi && (asama === "iki taşıma arası" || asama === "eski sürüm")) ||
        (yeniTasindi && asama === "paket yerinde") || (tamamlandi && asama === "sonuç tamamlandı")) kopyala();
  });
  function kopyala() {
    fs.cpSync(k.isler, path.join(goruntu, "isler"), { recursive: true });
    fs.cpSync(k.inceleme, path.join(goruntu, "inceleme"), { recursive: true });
  }
  try {
    expect((await degistir({ db: -12 })).status).toBe(202);
    await sira.bosalt();
  } finally {
    izle.mockRestore();
  }
  for (const [ad, hedef] of [["isler", k.isler], ["inceleme", k.inceleme]] as const) {
    fs.rmSync(hedef, { recursive: true });
    fs.renameSync(path.join(goruntu, ad), hedef);
  }
  const yedekKoku = isYolu("ara/muzik-yedek");
  const niyet = path.join(yedekKoku, fs.readdirSync(yedekKoku)[0]!, "niyet.json");
  const kayit = isOku(k, AD);
  if (asama === "eski sürüm") {
    fs.rmSync(niyet, { force: true });
    fs.rmSync(path.join(path.dirname(niyet), "9"), { force: true });
    fs.renameSync(path.dirname(niyet), path.join(yedekKoku, "kosu-Eski01"));
  } else if (asama === "sonuç tamamlandı") {
    expect(fs.existsSync(path.join(path.dirname(niyet), "bitti.json"))).toBe(true);
  } else {
    expect(fs.existsSync(niyet)).toBe(true);
  }
  expect(kayit?.cekimler_sha).not.toBe(once.cekimler_sha);
  if (asama === "kayıt yazıldı" || asama === "sonuç tamamlandı") expect(kayit?.muzik_secim).toEqual({ kimlik: null, db: -12 });
  expect(oku("ses/muzik.wav")).toBe("yeni müzik");
  expect(fs.existsSync(paketYolu())).toBe(asama !== "iki taşıma arası" && asama !== "eski sürüm");

  fs.copyFileSync(new URL("../../ayar.json", import.meta.url), path.join(k.depo, "ayar.json"));
  let oksuzBitsin!: () => void;
  const bekleme = new Promise<void>((coz) => { oksuzBitsin = coz; });
  const u = uygulamaKur({
    env: { ARAYUZ_TEST: "1", MOTOR_DEPO: k.depo, MOTOR_MUZIK: `${kok}-muzik` },
    ajan: { calistir: async () => { throw new Error("ajan çağrılmamalı"); } },
    calistirici: async () => { throw new Error("motor çağrılmamalı"); },
    ...(asama === "iki taşıma arası" && { oksuz: { varMi: () => true, bitsin: () => bekleme } }),
  });
  try {
    if (asama === "iki taşıma arası") {
      expect(u.sira.calisan()).toBe("baslangic:oksuz-seslendir");
      expect(fs.existsSync(paketYolu())).toBe(false);
      const sonraki = u.sira.ekle("sonraki", async () => isOku(k, AD)?.cekimler_sha);
      oksuzBitsin();
      expect(await sonraki).toBe(once.cekimler_sha);
    }
    await u.sira.bosalt();
    if (asama === "sonuç tamamlandı") {
      expect(u.is.muzikDegisimDurumu(AD)).toMatchObject({ durum: "bitti", hata: null });
      expect(isOku(k, AD)).toEqual(kayit);
      expect(oku("ses/muzik.wav")).toBe("yeni müzik");
      expect(fs.readFileSync(path.join(paketYolu(), "film.mp4"), "utf8")).toBe("yeni paket videosu");
    } else {
      expect(u.is.muzikDegisimDurumu(AD)).toEqual({
        durum: "hata", hata: "sunucu kapandı; önceki müzik geri yüklendi",
        muzik: { kimlik: "m-abcdefghij", ad: "Eski", gecici: false },
        eskiyecek_varyant: 0,
      });
      if (asama === "eski sürüm") {
        expect(isOku(k, AD)).toMatchObject({ paket: once.paket, cekimler_sha: once.cekimler_sha });
      } else {
        expect(isOku(k, AD)).toEqual(once);
      }
      for (const [alt, metin] of Object.entries(eskiDosyalar)) expect(oku(alt)).toBe(metin);
      expect(fs.existsSync(isYolu("KONTROL.onceki.md"))).toBe(false);
      expect(fs.readFileSync(path.join(paketYolu(), "film.mp4"), "utf8")).toBe("eski paket videosu");
    }
    expect(fs.readdirSync(k.inceleme)).toEqual(["2025-01-02-film"]);
    expect(fs.existsSync(yedekKoku)).toBe(false);
  } finally {
    oksuzBitsin();
    await u.kapat();
  }
});

it("geri yükleme yarıda başarısızsa yedekleri saklar ve yeni açılışta yeniden dener", async () => {
  const once = isKur();
  kontrolKodu = 1;
  const rename = fs.renameSync;
  const secim = vi.spyOn(fs, "renameSync").mockImplementation((kaynak, hedef) => {
    if (hedef === isYolu("ses/muzik.json") && String(kaynak).endsWith(".geri")) throw new Error("geri yükleme kesildi");
    rename(kaynak, hedef);
  });
  try {
    expect((await degistir({ db: -12 })).status).toBe(202);
    await sira.bosalt();
    expect(await durum()).toMatchObject({ durum: "hata", hata: expect.stringContaining("geri yükleme başarısız") });
    expect((await degistir()).status).toBe(409);
    expect((await iste("/api/bakim/temizle", { anahtarlar: ["ara"], isler: [AD] })).status).toBe(202);
    await sira.bosalt();
    const yedekKoku = isYolu("ara/muzik-yedek");
    const yedek = path.join(yedekKoku, fs.readdirSync(yedekKoku)[0]!);
    expect(fs.readFileSync(path.join(yedek, "0"), "utf8")).toBe(eskiDosyalar["ses/muzik.wav"]);
    expect(fs.readFileSync(path.join(yedek, "1"), "utf8")).toBe(eskiDosyalar["ses/muzik.json"]);
  } finally {
    secim.mockRestore();
  }

  fs.copyFileSync(new URL("../../ayar.json", import.meta.url), path.join(k.depo, "ayar.json"));
  const u = uygulamaKur({
    env: { ARAYUZ_TEST: "1", MOTOR_DEPO: k.depo, MOTOR_MUZIK: `${kok}-muzik` },
    ajan: { calistir: async () => { throw new Error("ajan çağrılmamalı"); } },
    calistirici: async () => { throw new Error("motor çağrılmamalı"); },
  });
  try {
    expect(u.is.muzikDegisimDurumu(AD)).toMatchObject({ durum: "hata", hata: "sunucu kapandı; önceki müzik geri yüklendi" });
    for (const [alt, metin] of Object.entries(eskiDosyalar)) expect(oku(alt)).toBe(metin);
    expect(isOku(k, AD)).toEqual(once);
    expect(fs.existsSync(isYolu("ara/muzik-yedek"))).toBe(false);
  } finally {
    await u.kapat();
  }
});

it("iş adı al olsa da kitaplık girdisinden ayrılır ve müzik yan koşusu durdurulur", async () => {
  isKur();
  const alPaketi = path.join(k.inceleme, "2025-01-02-al");
  fs.mkdirSync(alPaketi);
  const once = isKur("al", { paket: alPaketi, cekimler_sha: sha(eskiDosyalar["cekimler.json"].replace("cikti/film.mp4", "cikti/al.mp4")) });
  yaz(isYolu("cekimler.json", "al"), eskiDosyalar["cekimler.json"].replace("cikti/film.mp4", "cikti/al.mp4"));
  const birak = beklet("kapı");
  const kitaplik = vi.fn(async () => undefined);
  const al = sira.ekle("muzik:al", kitaplik);
  try {
    expect((await iste("/api/is/al/muzik", { muzik: null })).status).toBe(202);
    expect(sira.bekleyenler()).toEqual(["muzik:al", "muzik-degisim:al"]);
    expect((await iste("/api/is/al/durdur", {})).status).toBe(200);
    expect(sira.bekleyenler()).toEqual(["muzik:al"]);
    expect(isOku(k, "al")).toEqual(once);
  } finally {
    birak();
    await al;
  }
  expect(kitaplik).toHaveBeenCalledOnce();
  expect(argv).toEqual([]);
});

it("paket hazırlığı yarıda düşerse önceki paket ve dosyalar korunur", async () => {
  const once = isKur();
  paketKodu = 1;
  expect((await degistir({ db: -12 })).status).toBe(202);
  await sira.bosalt();
  expect(argv).toEqual(komutlar);
  for (const [alt, metin] of Object.entries(eskiDosyalar)) expect(oku(alt)).toBe(metin);
  expect(isOku(k, AD)).toEqual(once);
  expect(fs.readFileSync(path.join(paketYolu(), "film.mp4"), "utf8")).toBe("eski paket videosu");
  expect(fs.readdirSync(k.inceleme)).toEqual(["2025-01-02-film"]);
  expect(await durum()).toMatchObject({ durum: "hata" });
});

it("müzik çalışırken yeni müzik ve taslak istekleri 409 verir", async () => {
  isKur();
  let birak!: () => void;
  const bekleme = new Promise<void>((coz) => { birak = coz; });
  motorOncesi = () => bekleme;
  try {
    expect((await degistir()).status).toBe(202);
    expect(await durum()).toMatchObject({ durum: "calisiyor" });
    for (const r of [await degistir(), await iste("/api/is/film/taslak", {})]) {
      expect(r.status).toBe(409);
      expect(await r.json()).toMatchObject({ kod: "kullanimda" });
    }
  } finally {
    birak();
  }
  await sira.bosalt();
  expect(await durum()).toMatchObject({ durum: "bitti" });
});

it("yan koşu sürerken 409, kilitliyken 423 ve kurcalanmış kayıtta 422 verir", async () => {
  isKur();
  const birak = beklet("varyant:film:v-1");
  try {
    const r = await degistir();
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ kod: "kullanimda" });
  } finally {
    birak();
  }
  await sira.bosalt();
  kilitli = true;
  expect((await degistir()).status).toBe(423);
  kilitli = false;
  isKur(AD, { kurcalandi: true });
  expect((await degistir()).status).toBe(422);
  isKur();
  fs.unlinkSync(isYolu("metin.txt"));
  yaz(isYolu("metin.txt"), "kurcalanmış");
  expect((await degistir()).status).toBe(422);
  expect(oku("metin.txt")).toBe("kurcalanmış");
  isKur();
  fs.renameSync(isYolu("cekimler.json"), isYolu("baska.json"));
  fs.symlinkSync("baska.json", isYolu("cekimler.json"));
  expect((await degistir()).status).toBe(422);
  fs.unlinkSync(isYolu("cekimler.json"));
  const baskaPaket = path.join(k.inceleme, "2025-01-02-baska");
  fs.mkdirSync(baskaPaket);
  isKur(AD, { paket: baskaPaket });
  expect((await degistir()).status).toBe(422);
  expect(argv).toEqual([]);
});

it("bakım iş seçimi olmadan temizlik başlatmaz ve iş adlarını doğrular", async () => {
  isKur();
  yaz(isYolu("kaynak/A.mp4"), "kaynak");
  for (const secim of [{}, { isler: [] }]) {
    const yanit = await iste("/api/bakim/temizle", { anahtarlar: ["kaynaklar"], ...secim });
    expect(yanit.status).toBe(400);
    expect(await yanit.json()).toEqual({ hata: "temizlenecek işleri seç" });
  }
  for (const isler of [AD, [AD, "../baska"], Array.from({ length: 201 }, (_, i) => `is-${i}`)]) {
    expect((await iste("/api/bakim/temizle", { anahtarlar: ["kaynaklar"], isler })).status).toBe(400);
  }
  await sira.bosalt();
  expect(oku("kaynak/A.mp4")).toBe("kaynak");
});

it("bakım yalnız seçilen bitmiş ve boşta işleri temizler, önbelleği yeniler", async () => {
  isKur();
  isKur("uret", { asama: "uretim", durum: "durduruldu", paket: null });
  isKur("yan-kosu");
  isKur("secimsiz");
  for (const ad of [AD, "uret", "yan-kosu", "secimsiz"]) {
    yaz(isYolu("kaynak/A.mp4", ad), "kaynak");
    yaz(isYolu("ara/cekim/anahtar.mp4", ad), "onbellek");
  }
  const bakim = async () => (await iste("/api/bakim")).json();
  const once = await bakim();
  expect(once.kalemler.slice(0, 2)).toMatchObject([{ adet: 4, silinebilir: true }, { adet: 4, silinebilir: true }]);
  expect((await iste("/api/bakim/temizle", { anahtarlar: ["paketler"], isler: [AD] })).status).toBe(400);
  const birak = beklet("kapı");
  try {
    const r = await iste("/api/bakim/temizle", { anahtarlar: ["kaynaklar", "ara"], isler: [AD, "uret", "yan-kosu"] });
    expect(r.status).toBe(202);
    expect(await r.json()).toEqual({ kabul: true });
    expect(sira.bekleyenler()).toContain("bakim");
    void sira.ekle("taslak:yan-kosu", async () => {});
  } finally {
    birak();
  }
  await sira.bosalt();
  for (const alt of ["kaynak", "ara"]) {
    expect(fs.existsSync(isYolu(alt))).toBe(false);
    expect(fs.existsSync(isYolu(alt, "uret"))).toBe(true);
    expect(fs.existsSync(isYolu(alt, "yan-kosu"))).toBe(true);
    expect(fs.existsSync(isYolu(alt, "secimsiz"))).toBe(true);
  }
  expect((await bakim()).kalemler.slice(0, 2)).toMatchObject([{ adet: 3 }, { adet: 3 }]);
  expect((await iste("/api/bakim/temizle", { anahtarlar: ["ara"], isler: ["yan-kosu"] })).status).toBe(202);
  await sira.bosalt();
  expect(fs.existsSync(isYolu("ara", "yan-kosu"))).toBe(false);
  expect(fs.existsSync(isYolu("kaynak", "yan-kosu"))).toBe(true);
});

it("ara bakımı geri yükleme yedeklerini ve yan koşu durumlarını korur", async () => {
  isKur();
  const korunan = ["muzik-yedek/kosu-test/niyet.json", "muzik-degisim.json", "cekim-yeniden.json", "cekim-yedek-test/0", "varyantlar.json"];
  for (const alt of [...korunan, "cekim/onbellek.mp4"]) yaz(isYolu(`ara/${alt}`), alt);
  expect((await iste("/api/bakim/temizle", { anahtarlar: ["ara"], isler: [AD] })).status).toBe(202);
  await sira.bosalt();
  for (const alt of korunan) expect(oku(`ara/${alt}`)).toBe(alt);
  expect(fs.existsSync(isYolu("ara/cekim"))).toBe(false);
});
