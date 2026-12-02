import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { uygulamaKur } from "../src/ana.js";
import type { Ajan } from "../src/ajan.js";
import { isOku, isYaz } from "../src/durum.js";
import { ADIMLAR, type IsKaydi } from "../src/tipler.js";

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
const ENJEKTE: Ajan = { calistir: () => Promise.reject(new Error("bu testte çağrılmaz")) };
const temizlik: string[] = [];
afterEach(() => {
  for (const d of temizlik.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function kokKur(): Record<string, string> {
  const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "oksuz-")));
  temizlik.push(t);
  for (const d of ["depo", "isler", "kuyruk", "inceleme", "kesif"]) fs.mkdirSync(path.join(t, d), { recursive: true });
  fs.copyFileSync(path.join(SRC, "..", "..", "ayar.json"), path.join(t, "depo", "ayar.json"));
  const kok = (a: string): string => path.join(t, a);
  return { MOTOR_DEPO: kok("depo"), MOTOR_ISLER: kok("isler"), MOTOR_KUYRUK: kok("kuyruk"), MOTOR_INCELEME: kok("inceleme"), MOTOR_KESIF: kok("kesif"), MOTOR_ISLENEN: kok("islenen.jsonl"), HOME: "/h", ARAYUZ_TEST: "1" };
}

function calisanIs(): IsKaydi {
  return {
    aday: "a1", oyun: { ad: "GTA 6", kisa_ad: "GTA 6", takma_adlar: ["GTA VI"], yayinci: null }, tur: "t", baslik: "b", kesif: "k1", asama: "uretim", durum: "calisiyor",
    adimlar: Object.fromEntries(ADIMLAR.map((a) => [a, "bekliyor"])) as IsKaydi["adimlar"], onayli_metin_sha: null, cekimler_sha: null, metin_uyarilari: [],
    geri_donus_nedeni: null, kare_uyarilari: [], oturum: null, kontrol_turu: 0, hata: null, olusturma: "2026-01-01T00:00:00.000Z", guncelleme: "2026-01-01T00:00:00.000Z", paket: null,
  } as IsKaydi;
}

const bekle = (ms = 20): Promise<void> => new Promise((c) => setTimeout(c, ms));

describe("açılışta öksüz seslendir beklemesi", () => {
  it("bekleme çözülmeden kuyruğa giren iş başlamaz; çözülünce calisiyor işler yarida olur", async () => {
    const env = kokKur();
    let coz!: () => void;
    const bitti = new Promise<void>((c) => (coz = c));
    const u = uygulamaKur({ env, ajan: ENJEKTE, diskBosGb: () => 9, oksuz: { varMi: () => true, bitsin: () => bitti } });
    try {
      isYaz(u.k, "is1", calisanIs());
      let basladi = false;
      void u.sira.ekle("is:deneme", async () => void (basladi = true));
      await bekle();
      expect(basladi).toBe(false); // (a)
      expect(isOku(u.k, "is1")!.durum).toBe("calisiyor"); // henüz işaretlenmedi
      coz();
      await u.sira.bosalt();
      expect(basladi).toBe(true);
      expect(isOku(u.k, "is1")!.durum).toBe("yarida"); // (b)
      expect(u.ozet.isler).toBe(1);
    } finally {
      await u.kapat();
    }
  });

  it("bekleme sürerken kapat() tamamlanır (sinyal bekleyene ulaşır)", async () => {
    const env = kokKur();
    let sinyalAlindi = false;
    const u = uygulamaKur({
      env,
      ajan: ENJEKTE,
      diskBosGb: () => 9,
      oksuz: {
        varMi: () => true,
        bitsin: (sinyal) =>
          new Promise<void>((c) => {
            sinyal.addEventListener("abort", () => {
              sinyalAlindi = true;
              c();
            });
          }),
      },
    });
    await bekle(); // bekleme başladı
    const t0 = Date.now();
    await u.kapat();
    expect(sinyalAlindi).toBe(true);
    expect(Date.now() - t0).toBeLessThan(2500); // zaman aşımına (3 sn) kalmadan
  });

  it("enjeksiyon ürün yolunda açılamaz: ana.ts ortam değişkeninden okumaz, main() vermez", () => {
    const ana = fs.readFileSync(path.join(SRC, "ana.ts"), "utf8");
    expect(ana.slice(ana.indexOf("function main()"))).not.toContain("oksuz");
    expect(ana).not.toMatch(/env\.[A-Z_]*OKSUZ/);
  });

  it.skipIf(process.platform !== "darwin")("kapanış ön koşuyu da iptal eder; asıl gövdesi başlamaz", async () => {
    const env = kokKur();
    env.SHORTS_HAZIRLIK = path.join(path.dirname(env.MOTOR_ISLER!), "hazirlik");
    const ayarYolu = path.join(env.MOTOR_DEPO!, "ayar.json");
    fs.writeFileSync(ayarYolu, JSON.stringify({ ...JSON.parse(fs.readFileSync(ayarYolu, "utf8")), uretim: { paralel: true } }));
    const u = uygulamaKur({ env, ajan: ENJEKTE, diskBosGb: () => 9 });
    const asil = vi.fn(async () => {});
    const ajan = u.sira.ekle("is:a", async (sinyal) => {
      void u.sira.ajanda(true);
      if (!sinyal.aborted) await new Promise<void>((coz) => sinyal.addEventListener("abort", () => coz(), { once: true }));
      await u.sira.ajanda(false);
    });
    let onSinyal: AbortSignal | undefined;
    let serbest!: () => void;
    const motor = new Promise<void>((coz) => { serbest = coz; });
    const ikinci = u.sira.ekle("is:b", asil, { onKosu: async (sinyal) => {
      onSinyal = sinyal;
      sinyal.addEventListener("abort", serbest, { once: true });
      await motor;
      return "duraklat";
    } }).catch((h: unknown) => h);
    try {
      await bekle();
      expect(onSinyal).toBeDefined();
      const kapandi = u.kapat();
      expect(onSinyal?.aborted).toBe(true);
      await kapandi;
      expect(await ikinci).toMatchObject({ name: "Cakisma" });
      expect(asil).not.toHaveBeenCalled();
    } finally {
      serbest();
      await u.kapat();
      await Promise.all([ajan, ikinci]);
    }
  });

  it.each([undefined, false])("uretim.paralel %s iken yuva açılmaz", async (paralel) => {
    const env = kokKur();
    env.SHORTS_HAZIRLIK = path.join(path.dirname(env.MOTOR_ISLER!), "hazirlik");
    const ayarYolu = path.join(env.MOTOR_DEPO!, "ayar.json");
    fs.writeFileSync(ayarYolu, JSON.stringify({ ...JSON.parse(fs.readFileSync(ayarYolu, "utf8")), uretim: paralel === undefined ? undefined : { paralel } }));
    const u = uygulamaKur({ env, ajan: ENJEKTE, diskBosGb: () => 9 });
    const onKosu = vi.fn(async () => "duraklat" as const);
    try {
      const ajan = u.sira.ekle("is:a", async () => {
        void u.sira.ajanda(true);
        await bekle();
        await u.sira.ajanda(false);
      });
      const ikinci = u.sira.ekle("is:b", async () => {}, { onKosu });
      await Promise.all([ajan, ikinci]);
      expect(onKosu).not.toHaveBeenCalled();
      expect(fs.existsSync(env.SHORTS_HAZIRLIK)).toBe(false);
    } finally {
      await u.kapat();
    }
  });
});
