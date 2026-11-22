import { describe, expect, it } from "vitest";
import { durdurulabilir, gorunenAdimlar, uretimSeridi } from "../src/uretim-durumu";
import { ADIM_SIRASI } from "../src/metinler";
import { isOrnegi } from "./yardimci";

const kontrolHata = { kontrol: "hata" as const };
const adimlar = (p: Partial<ReturnType<typeof isOrnegi>["adimlar"]>) => ({ ...isOrnegi().adimlar, ...p });

describe("üretim durumu", () => {
  it("gorunen_adimlar", () => {
    expect(gorunenAdimlar(isOrnegi({ asama: "hazirlik" }))).toEqual(["onay", "topla", "metin"]);
    expect(gorunenAdimlar(isOrnegi({ asama: "metin_onayi" }))).toEqual(["onay", "topla", "metin"]);
    expect(gorunenAdimlar(isOrnegi({ asama: "uretim" }))).toEqual(ADIM_SIRASI);
  });

  it("oncelik_kurcalandi_once", () => {
    const k = isOrnegi({ kurcalandi: true, tukendi: true, durum: "hata", hata: { adim: "kontrol", ileti: "x" }, adimlar: adimlar(kontrolHata) });
    expect(uretimSeridi(k)).toEqual({ renk: "kirmizi", metin: "Ajan bu işin dosyalarına dokundu; konu yeniden seçilmeli", eylem: "yeni_kesif", rapor: false });
  });

  it("oncelik_goruntu_yetersiz_kontrol_hatasindan_once", () => {
    const k = isOrnegi({ durum: "goruntu_yetersiz", tukendi: true, hata: { adim: null, ileti: "çekim yok" }, adimlar: adimlar(kontrolHata) });
    expect(uretimSeridi(k)).toEqual({ renk: "gri", metin: "çekim yok", eylem: "yeni_kesif", rapor: false });
  });

  it("oncelik_kontrol_kurgudan_once", () => {
    const k = isOrnegi({ tukendi: true, son_red: "kesim 2 kısa", durum: "hata", adimlar: adimlar(kontrolHata) });
    expect(uretimSeridi(k)).toEqual({ renk: "kirmizi", metin: "Kontrol 3 turda geçmedi", eylem: "surdur", rapor: true });
  });

  it("kolların_eylemi", () => {
    expect(uretimSeridi(isOrnegi({ tukendi: true, son_red: "kesim 2 kısa", durum: "hata" }))).toEqual({
      renk: "kirmizi",
      metin: "Kurgu taslağı 3 kez reddedildi: kesim 2 kısa",
      eylem: "surdur",
      rapor: false,
    });
    expect(uretimSeridi(isOrnegi({ tukendi: true, durum: "hata" }))?.metin).toBe("Kurgu taslağı 3 kez reddedildi");
    expect(uretimSeridi(isOrnegi({ durum: "durduruldu" }))).toEqual({ renk: "sari", metin: "Durduruldu", eylem: "surdur", rapor: false });
    expect(uretimSeridi(isOrnegi({ durum: "yarida" }))).toEqual({ renk: "sari", metin: "Yarıda kaldı", eylem: "surdur", rapor: false });
    expect(uretimSeridi(isOrnegi({ durum: "hata", hata: { adim: "kur", ileti: "render başarısız" } }))).toEqual({
      renk: "kirmizi",
      metin: "render başarısız",
      eylem: "surdur",
      rapor: false,
    });
    expect(uretimSeridi(isOrnegi({ durum: "calisiyor" }))).toBeNull();
    expect(uretimSeridi(isOrnegi({ durum: "bitti" }))).toBeNull();
  });

  it("durdurulabilir", () => {
    expect(durdurulabilir(isOrnegi({ durum: "sirada" }))).toBe(true);
    expect(durdurulabilir(isOrnegi({ durum: "calisiyor" }))).toBe(true);
    for (const d of ["bekliyor", "hata", "durduruldu", "yarida", "bitti", "goruntu_yetersiz"] as const) expect(durdurulabilir(isOrnegi({ durum: d }))).toBe(false);
  });
});
