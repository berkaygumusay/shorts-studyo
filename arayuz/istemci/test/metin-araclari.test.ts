import { beforeEach, describe, expect, it } from "vitest";
import { ilkCumle, ilkCumleyiDegistir, kelimeSayisi, tahminiSaniye, vurgula } from "../src/metin-araclari";
import { duzenlemeAl, duzenlemeSil, duzenlemeYaz } from "../src/taslak-deposu";

describe("metin araçları", () => {
  it("ilkCumle", () => {
    expect(ilkCumle("Bu tren. Kimse bilmiyor.")).toBe("Bu tren.");
    expect(ilkCumle("Ne? Evet.")).toBe("Ne?");
    expect(ilkCumle("Dur! Git.")).toBe("Dur!");
    expect(ilkCumle("Belki… Sonra.")).toBe("Belki…");
    expect(ilkCumle("  Baştaki boşluk. Sonra.")).toBe("Baştaki boşluk.");
    expect(ilkCumle("Nokta yok burada")).toBe("Nokta yok burada");
    expect(ilkCumle("3.5 kg ağır. Evet.")).toBe("3.5 kg ağır.");
    expect(ilkCumle("Tek cümle.")).toBe("Tek cümle.");
  });

  it("ilkCumleyiDegistir kalanı korur", () => {
    expect(ilkCumleyiDegistir("Bu tren. Kimse bilmiyor.", "Yeni giriş!")).toBe("Yeni giriş! Kimse bilmiyor.");
    expect(ilkCumleyiDegistir("Bir.\n\nİki. Üç.", "X.")).toBe("X.\n\nİki. Üç.");
    expect(ilkCumleyiDegistir("Nokta yok", "Y.")).toBe("Y.");
  });

  it("vurgula", () => {
    const m = "Bir şey oldu. Kimse bilmiyor. Sonra bitti.";
    expect(vurgula(m, ["Kimse bilmiyor.", "Sonra bitti."])).toEqual([
      { metin: "Bir şey oldu. ", uyari: false },
      { metin: "Kimse bilmiyor.", uyari: true },
      { metin: " ", uyari: false },
      { metin: "Sonra bitti.", uyari: true },
    ]);
    expect(vurgula(m, ["yok böyle cümle"])).toEqual([{ metin: m, uyari: false }]);
    expect(vurgula(m, [])).toEqual([{ metin: m, uyari: false }]);
    // Çakışanlar: erken başlayan kazanır, çakışan atlanır.
    expect(vurgula("abcdef", ["abcd", "cdef"]).filter((p) => p.uyari).map((p) => p.metin)).toEqual(["abcd"]);
  });

  it("kelime ve süre", () => {
    const yuz = Array.from({ length: 132 }, () => "kelime").join(" ");
    expect(kelimeSayisi(yuz)).toBe(132);
    expect(tahminiSaniye(yuz)).toBe(47);
    expect(kelimeSayisi("  ")).toBe(0);
  });
});

describe("taslak deposu", () => {
  beforeEach(() => {
    duzenlemeSil("is-a");
    duzenlemeSil("is-b");
  });
  it("kayıt sha ile birlikte döner; silinir", () => {
    expect(duzenlemeAl("is-a")).toBeNull();
    duzenlemeYaz("is-a", "s1", "düzenlenmiş");
    expect(duzenlemeAl("is-a")).toEqual({ sha: "s1", metin: "düzenlenmiş", gonderilen: null });
    duzenlemeYaz("is-a", "s1", "daha", "gönderilen");
    duzenlemeYaz("is-a", "s1", "daha çok");
    expect(duzenlemeAl("is-a")).toEqual({ sha: "s1", metin: "daha çok", gonderilen: "gönderilen" });
    expect(duzenlemeAl("is-b")).toBeNull();
    duzenlemeSil("is-a");
    expect(duzenlemeAl("is-a")).toBeNull();
  });
  it("bellek boşken sessionStorage'dan okur; depolama atarsa bellek çalışır", () => {
    duzenlemeYaz("is-a", "s1", "kalıcı");
    expect(sessionStorage.getItem("taslak:is-a")).not.toBeNull();
    const orijinal = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error("dolu");
    };
    try {
      duzenlemeYaz("is-b", "s9", "bellekte");
      expect(duzenlemeAl("is-b")?.metin).toBe("bellekte");
    } finally {
      Storage.prototype.setItem = orijinal;
    }
  });
});
