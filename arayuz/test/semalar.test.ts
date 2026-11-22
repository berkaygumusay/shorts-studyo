import { describe, expect, it } from "vitest";
import { gizliKarakterVar, MetinCiktisiSemasi } from "../src/semalar.js";

const IYI = {
  goruntu_yetersiz: null,
  metin: "Birinci satır.\nİkinci satır.",
  iddialar: [{ iddia: "Bir iddia", kaynak: "A", zaman: 1, durum: "kanit" as const }],
  kanca_varyantlari: ["Bir.", "İki.", "Üç."],
};

const GIZLILER: [string, string][] = [
  ["denetim karakteri (Cc)", "a\u0007b"],
  ["sekme (Cc, \\n değil)", "a\tb"],
  ["sağdan sola geçersiz kılma (Cf)", "a\u202eb"],
  ["sıfır genişlikli bitiştirici (Cf)", "a\u200db"],
  ["yetim vekil (Cs)", "a\ud800b"],
  ["satır ayırıcı", "a\u2028b"],
  ["paragraf ayırıcı", "a\u2029b"],
];

describe("gizliKarakterVar", () => {
  it("satır sonu serbest, düz metin temiz", () => {
    expect(gizliKarakterVar("düz metin\nikinci satır, Türkçe İ ğ ş")).toBe(false);
    expect(gizliKarakterVar("")).toBe(false);
  });
  it.each(GIZLILER)("%s yakalanır (yineleyen çağrılarda da)", (_ad, m) => {
    expect(gizliKarakterVar(m)).toBe(true);
    expect(gizliKarakterVar(m)).toBe(true); // durumsuz düzenli ifade
  });
});

describe("MetinCiktisiSemasi gizli karakter", () => {
  it("temiz çıktı geçer", () => {
    expect(MetinCiktisiSemasi.safeParse(IYI).success).toBe(true);
  });
  it.each(GIZLILER)("metin, iddia ve kanca alanlarında %s reddedilir", (_ad, m) => {
    expect(MetinCiktisiSemasi.safeParse({ ...IYI, metin: m }).success).toBe(false);
    expect(MetinCiktisiSemasi.safeParse({ ...IYI, iddialar: [{ ...IYI.iddialar[0]!, iddia: m }] }).success).toBe(false);
    expect(MetinCiktisiSemasi.safeParse({ ...IYI, kanca_varyantlari: ["Bir.", m, "Üç."] }).success).toBe(false);
  });
});
