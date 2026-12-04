import { describe, expect, it } from "vitest";
import { ajanEviYolu, cliYoluCoz, gercekOnKosullari, JETON_SERVISI, KAPANIS_BEKLEME_MS, varsayilanJetonOku, type OnKosulBagimliliklari } from "../src/ana.js";
import { SANDBOX_EXEC } from "../src/kum-havuzu.js";
import { SirHatasi } from "../src/sir-araci.js";
import type { Kokler } from "../src/yollar.js";

const k = { depo: "/d" } as unknown as Kokler;
const CLI = "/d/arayuz/node_modules/@anthropic-ai/claude-agent-sdk-darwin-arm64/claude";

function bag(d: Partial<OnKosulBagimliliklari> = {}): OnKosulBagimliliklari {
  return { platform: "darwin", varMi: () => true, jetonOku: async () => "j", ...d };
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
    expect(JETON_SERVISI).toBe("shorts-studyo.sir.claude");
    expect(ajanEviYolu("/h")).toBe("/h/Library/Application Support/shorts-studyo");
    expect(cliYoluCoz("/d", "arm64")).toBe(CLI);
    expect(cliYoluCoz("/d", "x64")).toContain("darwin-x64/claude");
  });

  it("test kipinde reddedilir (env ya da süreç)", async () => {
    await expect(gercekOnKosullari({ ARAYUZ_TEST: "1" }, k, bag())).rejects.toThrow("test kipinde gerçek ajan başlatılamaz");
    process.env.ARAYUZ_TEST = "1";
    try {
      await expect(gercekOnKosullari({}, k, bag())).rejects.toThrow("test kipinde gerçek ajan başlatılamaz");
    } finally {
      geri();
    }
  });

  it("sırayla eksikler kendi iletisiyle", async () => {
    temizle();
    try {
      await expect(gercekOnKosullari({}, k, bag({ platform: "linux", varMi: () => false }))).rejects.toThrow("yalnız macOS'ta");
      await expect(gercekOnKosullari({}, k, bag({ varMi: () => false }))).rejects.toThrow("sandbox-exec bulunamadı");
      await expect(gercekOnKosullari({}, k, bag({ varMi: (p) => p === SANDBOX_EXEC }))).rejects.toThrow("Claude Code ikilisi bulunamadı");
      await expect(gercekOnKosullari({}, k, bag({ jetonOku: async () => null }))).rejects.toThrow("Claude jetonu Anahtar Zinciri'nde yok (shorts-studyo.sir.claude); Shorts Stüdyo > Sırları taşı");
      await expect(gercekOnKosullari({}, k, bag({ jetonOku: () => varsayilanJetonOku() }))).rejects.toThrow("Claude jetonu Anahtar Zinciri'nde yok: sır aracısı yok; Shorts Stüdyo uygulamasından aç");
      const hata = Object.assign(new SirHatasi("erisim_reddedildi"), { message: "GIZLI-DEGER-123" });
      await expect(gercekOnKosullari({}, k, bag({ jetonOku: async () => { throw hata; } }))).rejects.toMatchObject({ message: "Claude jetonu Anahtar Zinciri'nde yok: erişilemedi (erisim_reddedildi)" });
    } finally {
      geri();
    }
  });

  it("hepsi varsa yalnız claude sırrı bir kez okunur", async () => {
    temizle();
    try {
      const gorulen: string[] = [];
      const sirlar: string[] = [];
      const s = await gercekOnKosullari({}, k, bag({ varMi: (p) => (gorulen.push(p), true),
        jetonOku: () => varsayilanJetonOku({ oku: async (sir) => { sirlar.push(sir); return "j"; } }),
      }));
      expect(s).toEqual({ jeton: "j", cliYolu: cliYoluCoz("/d") });
      expect(gorulen).toEqual([SANDBOX_EXEC, cliYoluCoz("/d")]);
      expect(sirlar).toEqual(["claude"]);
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
