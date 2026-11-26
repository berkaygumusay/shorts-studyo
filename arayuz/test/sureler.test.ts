import { describe, expect, it } from "vitest";
import { surelerOlustur } from "../src/sureler.js";

const s = (adim: string, bas: string, bit: string | null, ms: number | null, sonuc: string) => ({ adim, baslangic: bas, bitis: bit, sure_ms: ms, sonuc });
const T = (sn: number): string => new Date(Date.UTC(2026, 10, 25, 18, 0, sn)).toISOString();

describe("surelerOlustur", () => {
  it("alan yoksa ya da dizi değilse her şey boş", () => {
    for (const k of [{}, { adim_sureleri: "x" }, { adim_sureleri: null }, null, 5]) {
      expect(surelerOlustur(k, [])).toEqual({ adimlar: [], toplam_ms: 0, tahmin: [] });
    }
  });

  it("deneme adım başına 1'den artar; sürenin bitiş ve süresi null; toplam yalnız ölçülenleri toplar", () => {
    const k = { adim_sureleri: [s("kur", T(0), T(30), 30000, "bitti"), s("kontrol", T(31), T(33), 2000, "hata"), s("kontrol", T(40), null, null, "suruyor"), s("kur", T(50), T(55), 5000, "iptal")] };
    const r = surelerOlustur(k, []);
    expect(r.adimlar.map((e) => [e.adim, e.deneme, e.sonuc])).toEqual([["kur", 1, "bitti"], ["kontrol", 1, "hata"], ["kontrol", 2, "suruyor"], ["kur", 2, "iptal"]]);
    expect(r.adimlar[2]).toMatchObject({ bitis: null, sure_ms: null });
    expect(r.toplam_ms).toBe(37000);
  });

  it("sürerken gelen bitiş/süre yok sayılır; bozuk öğe, bilinmeyen adım ve negatif süre atlanır/null olur", () => {
    const k = { adim_sureleri: [s("kur", T(0), T(5), 5000, "suruyor"), { adim: "kur" }, s("uydurma", T(0), T(1), 1000, "bitti"), s("kontrol", T(0), T(9), -4, "bitti"), s("paket", "dun", null, null, "bitti")] };
    const r = surelerOlustur(k, []);
    expect(r.adimlar).toHaveLength(2);
    expect(r.adimlar[0]).toMatchObject({ adim: "kur", bitis: null, sure_ms: null });
    expect(r.adimlar[1]).toMatchObject({ adim: "kontrol", sure_ms: 9000 }); // negatif süre yerine bitiş-başlangıç
  });

  it("tahmin: diğer işlerin yalnız bitti kayıtlarının ortancası; kendisi ve ölçümsüz adımlar yok", () => {
    const diger = (...e: ReturnType<typeof s>[]) => ({ adim_sureleri: e });
    const r = surelerOlustur(
      { adim_sureleri: [s("kontrol", T(0), T(99), 99000, "bitti")] },
      [diger(s("kontrol", T(0), T(2), 2000, "bitti"), s("kur", T(0), T(1), 1000, "hata")), diger(s("kontrol", T(0), T(6), 6000, "bitti")), diger(s("kontrol", T(0), T(9), 9000, "bitti")), diger(s("kontrol", T(0), null, null, "suruyor")), {}, null],
    );
    expect(r.tahmin).toEqual([{ adim: "kontrol", ortanca_ms: 6000, ornek: 3 }]);
    const cift = surelerOlustur({}, [diger(s("kur", T(0), T(1), 1001, "bitti")), diger(s("kur", T(0), T(2), 2000, "bitti"))]);
    expect(cift.tahmin).toEqual([{ adim: "kur", ortanca_ms: 1501, ornek: 2 }]); // çift sayıda: ortadaki ikinin ortalaması
  });
});
