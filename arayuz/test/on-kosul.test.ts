import { describe, expect, it } from "vitest";
import { ajanEviYolu, cliYoluCoz, gercekOnKosullari, JETON_SERVISI, KAPANIS_BEKLEME_MS, type OnKosulBagimliliklari } from "../src/ana.js";
import { SANDBOX_EXEC } from "../src/kum-havuzu.js";
import type { Kokler } from "../src/yollar.js";

const k = { depo: "/d" } as unknown as Kokler;
const CLI = "/d/arayuz/node_modules/@anthropic-ai/claude-agent-sdk-darwin-arm64/claude";

function bag(d: Partial<OnKosulBagimliliklari> = {}): OnKosulBagimliliklari {
  return { platform: "darwin", varMi: () => true, jetonOku: () => "j", ...d };
}

describe("gerçek ajan ön koşulları", () => {
  const eski = process.env.ARAYUZ_TEST;
  const temizle = (): void => {
    delete process.env.ARAYUZ_TEST;
  };
  const geri = (): void => {
    if (eski === undefined) delete process.env.ARAYUZ_TEST;
    else process.env.ARAYUZ_TEST = eski;
  };

  it("yollar", () => {
    expect(JETON_SERVISI).toBe("shorts-studyo-claude");
    expect(ajanEviYolu("/h")).toBe("/h/Library/Application Support/shorts-studyo");
    expect(cliYoluCoz("/d", "arm64")).toBe(CLI);
    expect(cliYoluCoz("/d", "x64")).toContain("darwin-x64/claude");
  });

  it("test kipinde reddedilir (env ya da süreç)", () => {
    expect(() => gercekOnKosullari({ ARAYUZ_TEST: "1" }, k, bag())).toThrow("test kipinde gerçek ajan başlatılamaz");
    process.env.ARAYUZ_TEST = "1";
    try {
      expect(() => gercekOnKosullari({}, k, bag())).toThrow("test kipinde gerçek ajan başlatılamaz");
    } finally {
      geri();
    }
  });

  it("sırayla eksikler kendi iletisiyle", () => {
    temizle();
    try {
      expect(() => gercekOnKosullari({}, k, bag({ platform: "linux", varMi: () => false, jetonOku: () => null }))).toThrow("yalnız macOS'ta");
      expect(() => gercekOnKosullari({}, k, bag({ varMi: () => false, jetonOku: () => null }))).toThrow("sandbox-exec bulunamadı");
      expect(() => gercekOnKosullari({}, k, bag({ varMi: (p) => p === SANDBOX_EXEC, jetonOku: () => null }))).toThrow("Claude Code ikilisi bulunamadı");
      expect(() => gercekOnKosullari({}, k, bag({ jetonOku: () => null }))).toThrow("Anahtar Zinciri'nde yok");
      expect(() => gercekOnKosullari({}, k, bag({ jetonOku: () => "" }))).toThrow("Anahtar Zinciri'nde yok");
    } finally {
      geri();
    }
  });

  it("hepsi varsa jeton ve cli yolu döner; ileti jeton içermez", () => {
    temizle();
    try {
      const gorulen: string[] = [];
      const s = gercekOnKosullari({}, k, bag({ varMi: (p) => (gorulen.push(p), true) }));
      expect(s).toEqual({ jeton: "j", cliYolu: cliYoluCoz("/d") });
      expect(gorulen).toEqual([SANDBOX_EXEC, cliYoluCoz("/d")]);
      let ileti = "";
      try {
        gercekOnKosullari({}, k, bag({ jetonOku: () => null }));
      } catch (e) {
        ileti = (e as Error).message;
      }
      expect(ileti).not.toContain("sk-");
    } finally {
      geri();
    }
  });
});

describe("kapanış bekleme süresi", () => {
  it("ajanın en kötü kapanışından (2 sn + 5 sn) uzun", () => {
    expect(KAPANIS_BEKLEME_MS).toBe(10_000);
    expect(KAPANIS_BEKLEME_MS).toBeGreaterThan(2000 + 5000);
  });
});
