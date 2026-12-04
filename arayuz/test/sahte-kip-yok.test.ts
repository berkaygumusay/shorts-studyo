import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { uygulamaKur } from "../src/ana.js";
import type { Ajan } from "../src/ajan.js";

// Sahte ajan KİPİ ürün kodundan kaldırıldı: sahte ajan yalnız test koduna aittir ve yalnız `o.ajan` ile enjekte edilir.

const temizleCagrilari = vi.hoisted(() => [] as unknown[]);
vi.mock("../src/gercek-ajan.js", async (orijinal) => {
  const m = await orijinal<typeof import("../src/gercek-ajan.js")>();
  return { ...m, artikAjaniTemizle: (o: unknown) => void temizleCagrilari.push(o) };
});

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
const GERCEK_AYAR = path.join(SRC, "..", "..", "ayar.json");
const ENJEKTE: Ajan = { calistir: () => Promise.reject(new Error("bu testte çağrılmaz")) };
const RET = "sahte ajan kipi kaldırıldı";

const temizlik: string[] = [];
afterEach(() => {
  for (const d of temizlik.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function kokKur(): { t: string; env: Record<string, string> } {
  const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sahte-yok-")));
  temizlik.push(t);
  for (const d of ["depo", "isler", "kuyruk", "inceleme", "kesif"]) fs.mkdirSync(path.join(t, d), { recursive: true });
  fs.copyFileSync(GERCEK_AYAR, path.join(t, "depo", "ayar.json"));
  const kok = (a: string): string => path.join(t, a);
  return {
    t,
    env: { MOTOR_DEPO: kok("depo"), MOTOR_ISLER: kok("isler"), MOTOR_KUYRUK: kok("kuyruk"), MOTOR_INCELEME: kok("inceleme"), MOTOR_KESIF: kok("kesif"), MOTOR_ISLENEN: kok("islenen.jsonl"), HOME: "/h" },
  };
}

describe("sahte ajan kipi kaldırıldı", () => {
  it("üretim kodu (src, alt dizinler dahil) sahte ajanı içermez, içe aktarmaz ve test/ dizininden hiçbir şey almaz", () => {
    expect(fs.existsSync(path.join(SRC, "sahte-ajan.ts"))).toBe(false);
    const dosyalar = (fs.readdirSync(SRC, { recursive: true }) as string[]).filter((a) => a.endsWith(".ts"));
    expect(dosyalar.length).toBeGreaterThan(10);
    for (const ad of dosyalar) {
      const metin = fs.readFileSync(path.join(SRC, ad), "utf8");
      expect(metin, ad).not.toMatch(/SahteAjan|senaryoyuYukle|sahte-ajan|ARAYUZ_SENARYO/);
      expect(metin, ad).not.toMatch(/(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)["'][^"']*\/test\//);
    }
  });

  it("main() ajan enjekte edemez: uygulamaKur yalnız env ve aracı ile çağrılır", () => {
    const ana = fs.readFileSync(path.join(SRC, "ana.ts"), "utf8");
    const main = ana.slice(ana.indexOf("function main("));
    expect(main).toContain("await uygulamaKur({ env, sirAraci })");
    expect(main.match(/uygulamaKur\(/g)).toHaveLength(1);
  });

  it("ARAYUZ_AJAN=sahte (ve her gerçek-dışı dolu değer) kilitten ve jeton okumadan ÖNCE reddedilir", () => {
    for (const deger of ["sahte", "x", "Gercek"]) {
      const { t, env } = kokKur();
      let jetonOkundu = false;
      const onKosul = { platform: "darwin", varMi: () => true, jetonOku: async () => ((jetonOkundu = true), "j") };
      expect(() => uygulamaKur({ env: { ...env, ARAYUZ_AJAN: deger }, onKosul }), deger).toThrow(RET);
      expect(jetonOkundu, deger).toBe(false);
      expect(fs.existsSync(path.join(t, "isler", ".arayuz.kilit")), deger).toBe(false);
    }
  });

  it("ARAYUZ_AJAN=sahte enjekte edilmiş ajanla da reddedilir (kimse ücretsiz sanmasın)", () => {
    const { t, env } = kokKur();
    expect(() => uygulamaKur({ env: { ...env, ARAYUZ_AJAN: "sahte" }, ajan: ENJEKTE })).toThrow(RET);
    expect(fs.existsSync(path.join(t, "isler", ".arayuz.kilit"))).toBe(false);
  });

  it("ARAYUZ_AJAN=gercek ve ARAYUZ_SENARYO zararsızca yok sayılır", () => {
    const { env } = kokKur();
    const u = uygulamaKur({ env: { ...env, ARAYUZ_AJAN: "gercek", ARAYUZ_SENARYO: "/yok/boyle/dizin", ARAYUZ_TEST: "1" }, ajan: ENJEKTE, diskBosGb: () => 9 });
    u.birak();
  });

  it("enjekte edilmiş ajan: jeton/sandbox ön koşulu denetlenmez, Anahtar Zinciri okunmaz", () => {
    const { env } = kokKur();
    const onKosul = {
      platform: "linux",
      varMi: (): boolean => {
        throw new Error("varMi çağrılmamalı");
      },
      jetonOku: async (): Promise<string | null> => {
        throw new Error("jetonOku çağrılmamalı");
      },
    };
    const u = uygulamaKur({ env: { ...env, ARAYUZ_TEST: "1" }, ajan: ENJEKTE, onKosul, diskBosGb: () => 9 });
    u.birak();
  });

  it("enjekte edilmiş ajanla artık ajan temizliği (artikAjaniTemizle) çalıştırılmaz", () => {
    const { env } = kokKur();
    temizleCagrilari.length = 0;
    const u = uygulamaKur({ env: { ...env, ARAYUZ_TEST: "1" }, ajan: ENJEKTE, diskBosGb: () => 9 });
    u.birak();
    expect(temizleCagrilari).toHaveLength(0);
  });

  it("ajan enjekte edilmezse varsayılan yol gerçek ajandır; ARAYUZ_AJAN verilmese de ön koşullar kilitten önce denetlenir", async () => {
    const { t, env } = kokKur();
    const onKosul = { platform: "linux", varMi: () => true, jetonOku: async () => "j" };
    const eski = process.env.ARAYUZ_TEST; // vitest bunu 1 yapar; gerçek ajan yolunu görmek için süreçte kaldırılır
    delete process.env.ARAYUZ_TEST;
    try {
      await expect(uygulamaKur({ env, onKosul })).rejects.toThrow("yalnız macOS'ta");
      await expect(uygulamaKur({ env: { ...env, ARAYUZ_AJAN: "gercek" }, onKosul })).rejects.toThrow("yalnız macOS'ta");
      await expect(uygulamaKur({ env: { ...env, ARAYUZ_TEST: "1" }, onKosul })).rejects.toThrow("test kipinde gerçek ajan başlatılamaz");
    } finally {
      if (eski !== undefined) process.env.ARAYUZ_TEST = eski;
    }
    expect(fs.existsSync(path.join(t, "isler", ".arayuz.kilit"))).toBe(false);
  });
});
