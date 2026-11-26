import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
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
});
