import { describe, expect, it } from "vitest";
import { ekranSec } from "../src/ekran-sec";
import { isOrnegi, isYanitiOrnegi, kesifOrnegi } from "./yardimci";

const isY = (p: Parameters<typeof isOrnegi>[0]) => isYanitiOrnegi({ kayit: isOrnegi(p) });

describe("ekranSec", () => {
  it("yeni", () => expect(ekranSec({ tur: "yeni" }, null, null)).toBe("yeni"));
  it("kesif_konu_bekliyor_konu", () =>
    expect(ekranSec({ tur: "kesif", kimlik: "k1" }, kesifOrnegi({ durum: "konu_bekliyor" }), null)).toBe("konu"));
  it("diger_kesif", () => {
    for (const durum of ["calisiyor", "oyun_bekliyor", "tur_bekliyor", "taraniyor", "hata"] as const)
      expect(ekranSec({ tur: "kesif", kimlik: "k1" }, kesifOrnegi({ durum }), null)).toBe("kesif");
  });
  it("is_metin_onayi_bekliyor_metin", () =>
    expect(ekranSec({ tur: "is", ad: "x" }, null, isY({ asama: "metin_onayi", durum: "bekliyor" }))).toBe("metin"));
  it("is_bitti", () => expect(ekranSec({ tur: "is", ad: "x" }, null, isY({ asama: "bitti", durum: "bitti" }))).toBe("bitti"));
  it("diger_is_uretim", () => {
    expect(ekranSec({ tur: "is", ad: "x" }, null, isY({ asama: "uretim", durum: "calisiyor" }))).toBe("uretim");
    expect(ekranSec({ tur: "is", ad: "x" }, null, isY({ asama: "metin_onayi", durum: "calisiyor" }))).toBe("uretim");
    expect(ekranSec({ tur: "is", ad: "x" }, null, isY({ asama: "hazirlik", durum: "hata" }))).toBe("uretim");
  });
});
