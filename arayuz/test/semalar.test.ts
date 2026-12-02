import { describe, expect, it } from "vitest";
import { gizliKarakterVar, MetinCiktisiSemasi } from "../src/semalar.js";

import { OlaySemasi } from "../src/tipler.js";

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

describe("§4.19 olay ekleri", () => {
  const olay = { sira: 1, zaman: "2026-12-02T00:00:00.000Z", tur: "motor", ileti: "örnek" };

  it.each([
    { cesit: "bulunan_video", id: "AAAAAAAAAAA", baslik: "<ham>", kanal: "A", url: "https://www.youtube.com/watch?v=AAAAAAAAAAA", kucuk_resim_url: "https://i.ytimg.com/vi/AAAAAAAAAAA/mqdefault.jpg" },
    { cesit: "kesif_asamasi", asama: "gelecekteki_asama" },
    { cesit: "son_kare", medya_anahtari: "son-kare", uretim_zamani: olay.zaman },
    { cesit: "ses_zarfi", ornek_araligi_ms: 2, tepe_degerleri: [0, 0.5, 1] },
    { cesit: "gelecekteki_ek", baska_alan: true },
  ])("$cesit ayrıştırılır ve alanlarını korur", (ek) => {
    const ilerleme = { yuzde: null, kalan_sure_tahmini_ms: 40 };
    expect(OlaySemasi.parse({ ...olay, ek, ilerleme })).toEqual({ ...olay, ek, ilerleme });
  });

  it.each([
    { cesit: "bulunan_video", id: "AAAAAAAAAAA", baslik: "x".repeat(301), kanal: "A", url: "https://www.youtube.com", kucuk_resim_url: "https://i.ytimg.com/vi/AAAAAAAAAAA/mqdefault.jpg" },
    { cesit: "kesif_asamasi" },
    { cesit: "son_kare", medya_anahtari: "son-kare", uretim_zamani: "dün" },
    { cesit: "ses_zarfi", ornek_araligi_ms: 1, tepe_degerleri: [1.01] },
    { cesit: "ses_zarfi", ornek_araligi_ms: 1, tepe_degerleri: Array(601).fill(0) },
  ])("geçersiz $cesit açık kümeye düşmez", (ek) => {
    expect(OlaySemasi.safeParse({ ...olay, ek }).success).toBe(false);
  });

  it("yüzdeyi 0–100 aralığıyla sınırlar", () => {
    expect(OlaySemasi.safeParse({ ...olay, ilerleme: { yuzde: 101, kalan_sure_tahmini_ms: null } }).success).toBe(false);
  });
});
