import { describe, expect, it } from "vitest";
import { motorSatirlari } from "../src/motor-gunlugu.js";

function kur(): { f: ReturnType<typeof motorSatirlari>; yazilan: Array<[string, string]>; saat: { t: number } } {
  const yazilan: Array<[string, string]> = [];
  const saat = { t: 5000 };
  return { f: motorSatirlari((ad, i) => void yazilan.push([ad, i]), () => saat.t), yazilan, saat };
}

describe("motorSatirlari", () => {
  it("null_ad_atilir", () => {
    const { f, yazilan } = kur();
    f(null, "out", "merhaba");
    expect(yazilan).toEqual([]);
  });

  it("uzun_satir_500", () => {
    const { f, yazilan } = kur();
    f("x", "out", "a".repeat(800));
    expect(yazilan).toHaveLength(1);
    expect(yazilan[0]![1]).toHaveLength(500);
    expect(yazilan[0]![1].endsWith("…")).toBe(true);
  });

  it("denetim_karakteri_bosluk", () => {
    const { f, yazilan } = kur();
    f("x", "out", "\u001b[31ma\tb​c\r");
    f("x", "err", " \t\u0007 ");
    expect(yazilan).toEqual([["x", "[31ma b c"]]);
  });

  it("saniyede_20", () => {
    const { f, yazilan, saat } = kur();
    for (let i = 0; i < 25; i++) f("x", "out", `satir ${i}`);
    expect(yazilan).toHaveLength(20);
    saat.t += 1000;
    f("x", "out", "yeni");
    expect(yazilan.slice(20)).toEqual([["x", "… 5 satır atlandı"], ["x", "yeni"]]);
  });

  it("isler_ayri_sayilir", () => {
    const { f, yazilan } = kur();
    for (let i = 0; i < 20; i++) f("a", "out", `s${i}`);
    f("b", "out", "b-satiri");
    f("a", "out", "atilir");
    expect(yazilan.filter(([ad]) => ad === "b")).toEqual([["b", "b-satiri"]]);
    expect(yazilan.filter(([ad]) => ad === "a")).toHaveLength(20);
  });

  it("yaz_hatasi_yutulur", () => {
    const f = motorSatirlari(() => {
      throw new Error("disk");
    });
    expect(() => f("x", "out", "satir")).not.toThrow();
  });
});
