import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kesitKanaliYaz } from "./yardimci/kanal.js";
import { uygulamaKur, type Uygulama } from "../src/ana.js";
import { metniDondur } from "../src/dondur.js";
import { isYaz, olaylariOku } from "../src/durum.js";
import { IsKaydiSemasi, type IsKaydi } from "../src/tipler.js";
import { kokleriCoz, type Kokler } from "../src/yollar.js";
import { yuklemeKaydiYolu, yuklemeleriOku } from "../src/yukleme.js";

const KAYIT = IsKaydiSemasi.parse(JSON.parse(fs.readFileSync(new URL("../ornekler/v3/is.json", import.meta.url), "utf8")).kayit);
const AYAR = JSON.parse(fs.readFileSync(new URL("../../ayar.json", import.meta.url), "utf8"));
const ILETI = "yüklenmiş işin kaynakları temizlendi";
const PAKET = "2026-11-30-ornek";
const YUKLEME = { video_id: "Abc_012-xYz", url: "https://youtu.be/Abc_012-xYz", gorunurluk: "gizli", kanal: "@ornek.kanal", zaman: "2026-11-30T11:12:13.000Z" };

let kok: string;
let k: Kokler;
let kayitYolu: string;
let env: Record<string, string>;
let uygulama: Uygulama | undefined;
let cerez: string | null;

function yaz(yol: string, veri = "örnek"): void {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, veri);
}

function ayar(temizle?: boolean): void {
  yaz(path.join(k.depo, "ayar.json"), JSON.stringify({ ...AYAR, yukleme: { kayit: "~/ornek.jsonl", kaynaklari_temizle: temizle } }));
}

function baslat(ek: Partial<Parameters<typeof uygulamaKur>[0]> = {}): Uygulama {
  uygulama = uygulamaKur({ env, ajan: { calistir: vi.fn().mockRejectedValue(new Error("ajan çağrılmamalı")) }, diskBosGb: () => 12, ...ek });
  cerez = uygulama.oturum.degistir(uygulama.oturum.tekKullanimlik);
  return uygulama;
}

function satir(paket = PAKET, ek: Record<string, unknown> = {}): string {
  return JSON.stringify({ paket, ...YUKLEME, ...ek }) + "\n";
}

function isHazirla(ad: string, paket: string, ek: Partial<IsKaydi> = {}): void {
  isYaz(k, ad, { ...KAYIT, paket: path.join(k.inceleme, paket), ...ek });
  for (const dosya of ["kaynak/ham/a.mp4", "ara/render.tmp", "cikti/video.mp4", "onay/koru.txt", "ses/anlatim/ham.mp3"]) {
    yaz(path.join(k.isler, ad, dosya));
  }
}

const varMi = (ad: string, dosya: string): boolean => fs.existsSync(path.join(k.isler, ad, dosya));
const temizlikOlaylari = (ad: string) => olaylariOku(k, ad).filter(({ ileti }) => ileti === ILETI);

async function getir(u: Uygulama, yol: string) {
  const r = await u.app.request(`http://127.0.0.1:${u.port}${yol}`, { headers: { Host: `127.0.0.1:${u.port}`, Cookie: `arayuz_oturum=${cerez}` } });
  expect(r.status).toBe(200);
  return r.json();
}

beforeEach(() => {
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "yukleme-")));
  kesitKanaliYaz(kok);
  kayitYolu = path.join(kok, "yuklemeler.jsonl");
  env = { MOTOR_DEPO: kok, ARAYUZ_TEST: "1", HOME: kok, MOTOR_YUKLEME_KAYDI: kayitYolu };
  vi.stubEnv("MOTOR_YUKLEME_KAYDI", kayitYolu);
  k = kokleriCoz(env);
  for (const dizin of [k.isler, k.kuyruk, k.inceleme, k.kesif]) fs.mkdirSync(dizin, { recursive: true });
  ayar();
});

afterEach(async () => {
  await uygulama?.kapat();
  uygulama = undefined;
  vi.unstubAllEnvs();
  fs.rmSync(kok, { recursive: true, force: true });
});

describe("yükleme kaydı", () => {
  it("bozuk JSON ve geçersiz şema atlanır, son geçerli satır kazanır", () => {
    const son = { video_id: "Xbc_012-xYz", url: "https://youtu.be/Xbc_012-xYz" };
    yaz(kayitYolu, satir() + "bozuk\n" + satir(PAKET, son) + satir(PAKET, { url: "https://youtu.be/baska-video" }) + satir(PAKET, { gorunurluk: "herkese-acik" }));
    expect(yuklemeleriOku(kayitYolu)).toEqual(new Map([[PAKET, { ...YUKLEME, ...son }]]));
  });

  it("eksik dosya boştur, ortam ayarın önüne geçer, ~ açılır", () => {
    expect(yuklemeKaydiYolu(k)).toBe(kayitYolu);
    expect(yuklemeleriOku(kayitYolu).size).toBe(0);
    vi.stubEnv("ARAYUZ_TEST", undefined);
    vi.stubEnv("MOTOR_YUKLEME_KAYDI", undefined);
    vi.stubEnv("HOME", kok);
    expect(yuklemeKaydiYolu(k)).toBe(path.join(kok, "ornek.jsonl"));
  });

  it("yalnız son 5 MB ve tam satırlar okunur", () => {
    const son = satir();
    yaz(kayitYolu, satir("2026-11-30-eski") + "x".repeat(5 * 1024 * 1024) + "\n" + son);
    expect([...yuklemeleriOku(kayitYolu).keys()]).toEqual([PAKET]);
  });

  it("iş ve paket ayrıntıları ile bakım dışarıdan eklenen kaydı önbelleksiz görür", async () => {
    ayar(false);
    isHazirla("ornek", PAKET);
    const hariciPaket = "2026-11-30-harici";
    yaz(path.join(k.inceleme, hariciPaket, "harici.mp4"));
    const u = baslat();
    expect(await getir(u, "/api/is/ornek")).toHaveProperty("yukleme", null);
    expect(await getir(u, `/api/paket/${hariciPaket}`)).toHaveProperty("yukleme", null);
    expect((await getir(u, "/api/bakim")).isler).toMatchObject([{ ad: "ornek", yuklendi: false }]);
    yaz(kayitYolu, satir() + satir(hariciPaket));
    expect(await getir(u, "/api/is/ornek")).toHaveProperty("yukleme", YUKLEME);
    expect(await getir(u, `/api/paket/${hariciPaket}`)).toHaveProperty("yukleme", YUKLEME);
    expect((await getir(u, "/api/bakim")).isler).toMatchObject([{ ad: "ornek", yuklendi: true }]);
  });
});

describe("yüklenmiş işlerin kendiliğinden temizliği", () => {
  it.each([
    ["2026-11-30T14:12:12.999+03:00", false],
    ["2026-11-30T14:12:13.000+03:00", true],
    ["2026-11-30T14:12:13.001+03:00", true],
  ])("%s zamanlı yükleme için işe aitlik ve temizlik: %s", async (zaman, yuklendi) => {
    isHazirla("ornek", PAKET, { olusturma: "2026-11-30T11:12:13.000Z" });
    yaz(kayitYolu, satir(PAKET, { zaman }));
    const u = baslat();
    await Promise.resolve();
    await u.sira.bosalt();

    expect(varMi("ornek", "kaynak")).toBe(!yuklendi);
    expect(varMi("ornek", "ara")).toBe(!yuklendi);
    expect(temizlikOlaylari("ornek")).toHaveLength(yuklendi ? 1 : 0);
    expect(await getir(u, "/api/is/ornek")).toHaveProperty("yukleme", yuklendi ? { ...YUKLEME, zaman } : null);
    expect((await getir(u, "/api/bakim")).isler).toMatchObject([{ ad: "ornek", yuklendi }]);
  });

  it("açılışta yalnız kayıtlı bitmiş işin kaynak/ ve ara/ dosyalarını siler, bir olay yazar", async () => {
    isHazirla("ornek", PAKET);
    isHazirla("kayitsiz", "2026-11-30-kayitsiz");
    isHazirla("bitmemis", "2026-11-30-bitmemis", { asama: "uretim", durum: "durduruldu" });
    isHazirla("temiz", "2026-11-30-temiz");
    fs.rmSync(path.join(k.isler, "temiz", "kaynak"), { recursive: true });
    fs.rmSync(path.join(k.isler, "temiz", "ara"), { recursive: true });
    yaz(path.join(k.inceleme, PAKET, "ornek.mp4"));
    yaz(kayitYolu, satir() + satir("2026-11-30-bitmemis") + satir("2026-11-30-temiz"));
    baslat();
    await vi.waitFor(() => expect(temizlikOlaylari("ornek")).toMatchObject([{ tur: "motor", ileti: ILETI }]));
    expect(varMi("ornek", "kaynak")).toBe(false);
    expect(varMi("ornek", "ara")).toBe(false);
    expect(fs.existsSync(path.join(k.inceleme, PAKET, "ornek.mp4"))).toBe(true);
    for (const dosya of ["cikti/video.mp4", "onay/koru.txt", "ses/anlatim/ham.mp3", "is.json"]) expect(varMi("ornek", dosya)).toBe(true);
    for (const ad of ["kayitsiz", "bitmemis"]) {
      expect(varMi(ad, "kaynak")).toBe(true);
      expect(varMi(ad, "ara")).toBe(true);
    }
    expect(temizlikOlaylari("temiz")).toEqual([]);
  });

  it("yalnız render artığı kalsa da temizler ve korunan yedek için yeniden olay yazmaz", async () => {
    isHazirla("ornek", PAKET);
    fs.rmSync(path.join(k.isler, "ornek", "kaynak"), { recursive: true });
    yaz(path.join(k.isler, "ornek", "ara", "muzik-yedek", "onceki.mp3"));
    yaz(kayitYolu, satir());
    const u = baslat();
    await vi.waitFor(() => expect(temizlikOlaylari("ornek")).toHaveLength(1));
    expect(varMi("ornek", "ara/render.tmp")).toBe(false);
    expect(varMi("ornek", "ara/muzik-yedek/onceki.mp3")).toBe(true);
    await u.kapat();
    const yeniden = baslat();
    await Promise.resolve();
    await yeniden.sira.bosalt();
    expect(temizlikOlaylari("ornek")).toHaveLength(1);
  });

  it("iş bitince kuyruk boşalana kadar çalışan işe dokunmaz, sonra yeni kaydı temizler", async () => {
    const ad = "ornek";
    const onay = metniDondur(k, ad, "This is an approved narration.", []);
    isHazirla(ad, PAKET, { asama: "uretim", durum: "durduruldu", onayli_metin_sha: onay, adimlar: { ...KAYIT.adimlar, temizlik: "bekliyor" } });
    yaz(path.join(k.isler, ad, "kaynaklar.json"), "{}");
    const u = baslat();
    await u.sira.bosalt();
    yaz(kayitYolu, satir());
    u.is.surdur(ad);
    let birak!: () => void;
    const bekle = new Promise<void>((coz) => { birak = coz; });
    const kosu = u.sira.ekle(`cekim-yeniden:${ad}`, async () => {
      await bekle;
      expect(varMi(ad, "kaynak")).toBe(true);
    });
    try {
      await vi.waitFor(() => expect(u.sira.calisan()).toBe(`cekim-yeniden:${ad}`));
      expect(u.is.oku(ad)?.asama).toBe("bitti");
      expect(temizlikOlaylari(ad)).toEqual([]);
      expect(varMi(ad, "kaynak")).toBe(true);
    } finally {
      birak();
      await kosu;
    }
    await vi.waitFor(() => expect(temizlikOlaylari(ad)).toHaveLength(1));
    expect(varMi(ad, "kaynak")).toBe(false);
  });

  it.each(["ayar kapalı", "kilitli"])("%s iken kaynaklar kalır", async (durum) => {
    ayar(durum !== "ayar kapalı");
    isHazirla("ornek", PAKET);
    yaz(kayitYolu, satir());
    const u = baslat();
    await Promise.resolve();
    if (durum === "kilitli") u.butunluk.kilitle("test");
    await u.sira.bosalt();
    expect(varMi("ornek", "kaynak")).toBe(true);
    expect(varMi("ornek", "ara")).toBe(true);
    expect(temizlikOlaylari("ornek")).toEqual([]);
  });
});
