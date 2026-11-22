import { act, fireEvent, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { KayitEkrani } from "../src/bilesenler/KayitEkrani";
import { Uretim } from "../src/ekranlar/Uretim";
import { ADIM_ADLARI, ADIM_SIRASI } from "../src/metinler";
import type { IsYaniti } from "../src/tipler";
import { UygulamaSaglayici } from "../src/durum";
import { SahteEventSource, durumOrnegi, ekranCiz, isOrnegi, isYanitiOrnegi, olayOrnegi, sahteFetch } from "./yardimci";

const AD = "gta6-ghost";
const DURDUR = `/api/is/${AD}/durdur`;
const SURDUR = `/api/is/${AD}/surdur`;
const bekle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const postlar = (f: { cagrilar: { yontem: string; yol: string; govde: unknown }[] }) => f.cagrilar.filter((c) => c.yontem === "POST");
const yanit = (kayit: Parameters<typeof isOrnegi>[0], p: Partial<IsYaniti> = {}): IsYaniti => isYanitiOrnegi({ kayit: isOrnegi(kayit), ...p });
const ciz = (y: IsYaniti, olaylar = [] as ReturnType<typeof olayOrnegi>[], yenile: () => void = () => {}, durum = {}) => ekranCiz(<Uretim ad={AD} is={y} olaylar={olaylar} yenile={yenile} />, { durum });
const OK = { durum: 200, govde: isOrnegi() };

beforeEach(() => {
  SahteEventSource.kur();
  window.location.hash = "";
});

describe("üretim ekranı", () => {
  it("baslikta_katalog_adi", async () => {
    sahteFetch({ "/api/turler": () => ({ durum: 200, govde: [{ anahtar: "easter-egg", ad: "Easter egg", aciklama: "x", uretilebilir: true }] }) });
    ciz(yanit({ asama: "hazirlik", durum: "calisiyor" }));
    await bekle();
    expect(screen.getByText("Örnek konu · GTA 6 · Easter egg")).toBeTruthy();
  });

  it("hazirlik_uc_adim", async () => {
    const f = sahteFetch({ [DURDUR]: () => OK });
    for (const durum of ["sirada", "calisiyor"] as const) {
      const { unmount } = ciz(yanit({ asama: "hazirlik", durum }));
      const liste = screen.getByRole("list", { name: "Adımlar" });
      expect(within(liste).getAllByRole("listitem").map((l) => l.textContent)).toEqual(["✓ Konu onayı", "● İndirme ve döküm", "○ Metin"]);
      expect(screen.queryByText("Seslendirme")).toBeNull();
      unmount();
    }
    ciz(yanit({ asama: "hazirlik", durum: "calisiyor" }));
    fireEvent.click(screen.getByRole("button", { name: "⏸ Durdur" }));
    await bekle();
    expect(postlar(f).map((c) => [c.yol, c.govde])).toEqual([[DURDUR, {}]]);
  });

  it("uretim_on_iki_adim", () => {
    const olaylar = [
      olayOrnegi(1, { tur: "adim", ileti: "seslendir bitti", zaman: "2026-11-23T10:00:03.000Z" }),
      olayOrnegi(2, { tur: "motor", ileti: "[motor] whisper çalışıyor", zaman: "2026-11-23T10:00:05.000Z" }),
    ];
    ciz(yanit({ asama: "uretim", durum: "calisiyor", adimlar: { ...isOrnegi().adimlar, onay: "bitti", topla: "bitti", metin: "bitti", seslendir: "suruyor" } }), olaylar);
    const liste = screen.getByRole("list", { name: "Adımlar" });
    const satirlar = within(liste).getAllByRole("listitem");
    expect(satirlar.map((l) => l.textContent?.slice(2))).toEqual(ADIM_SIRASI.map((a) => ADIM_ADLARI[a]));
    expect(satirlar[0]!.textContent).toBe("✓ Konu onayı");
    expect(satirlar[3]!.textContent).toBe("● Seslendirme");
    expect(satirlar[4]!.textContent).toBe("○ Sessizlik kırpma");
    expect(screen.getByText("Şu an:").parentElement!.textContent).toBe("Şu an: [motor] whisper çalışıyor");
    const gunluk = screen.getByRole("log", { name: "Günlük" });
    const saat = (z: string) => new Date(z).toLocaleTimeString("tr-TR");
    expect(gunluk.textContent).toContain(`${saat("2026-11-23T10:00:03.000Z")} seslendir bitti`);
    expect(gunluk.textContent).toContain(`${saat("2026-11-23T10:00:05.000Z")} [motor] whisper çalışıyor`);
    expect(saat("2026-11-23T10:00:03.000Z")).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });

  it("su_an_yalniz_calisirken", () => {
    ciz(yanit({ asama: "uretim", durum: "durduruldu" }), [olayOrnegi(1, { ileti: "eski satır" })]);
    expect(screen.queryByText("Şu an:")).toBeNull();
    expect(screen.getByRole("log", { name: "Günlük" }).textContent).toContain("eski satır");
  });

  it("durduruldu_yarida_surdur", async () => {
    const f = sahteFetch({ [SURDUR]: () => OK });
    const yenile = vi.fn();
    for (const [durum, metin] of [["durduruldu", "Durduruldu"], ["yarida", "Yarıda kaldı"]] as const) {
      const { unmount } = ciz(yanit({ asama: "uretim", durum }), [], yenile);
      const serit = screen.getByRole("status");
      expect(serit.textContent).toContain(metin);
      expect(serit.className).toContain("serit-sari");
      expect(screen.queryByRole("button", { name: /Durdur/ })).toBeNull();
      unmount();
    }
    ciz(yanit({ asama: "uretim", durum: "yarida" }), [], yenile);
    fireEvent.click(screen.getByRole("button", { name: "Sürdür" }));
    await bekle();
    expect(postlar(f).map((c) => [c.yol, c.govde])).toEqual([[SURDUR, {}]]);
    expect(yenile).toHaveBeenCalled();
  });

  it("kurcalandi_once", () => {
    ciz(yanit({ asama: "uretim", durum: "hata", kurcalandi: true, tukendi: true, hata: { adim: "kur", ileti: "render başarısız" } }));
    const serit = screen.getByRole("status");
    expect(serit.textContent).toContain("Ajan bu işin dosyalarına dokundu; konu yeniden seçilmeli");
    expect(serit.className).toContain("serit-kirmizi");
    expect(screen.queryByRole("button", { name: "Sürdür" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Raporu aç" })).toBeNull();
    expect(screen.getByRole("link", { name: "Yeni keşif" }).getAttribute("href")).toBe("#/yeni");
  });

  it("adim_hatasi", () => {
    ciz(yanit({ asama: "uretim", durum: "hata", hata: { adim: "kur", ileti: "render başarısız" }, adimlar: { ...isOrnegi().adimlar, kur: "hata" } }));
    const render = screen.getByText("Render").closest("li")!;
    expect(render.className).toContain("adim-hata");
    expect(render.textContent).toContain("render başarısız");
    expect(screen.getByRole("button", { name: "Sürdür" })).toBeTruthy();
  });

  it("tukendi_kontrol", async () => {
    sahteFetch({ [SURDUR]: () => OK });
    const rapor = "<script>alert(1)</script> kaynak payı %71";
    ciz(yanit({ asama: "uretim", durum: "hata", tukendi: true, adimlar: { ...isOrnegi().adimlar, kontrol: "hata" } }, { kontrol_raporu: rapor }));
    expect(screen.getByRole("status").textContent).toContain("Kontrol 3 turda geçmedi");
    expect(screen.getByRole("button", { name: "Sürdür" })).toBeTruthy();
    expect(screen.queryByText(/script/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Raporu aç" }));
    const pre = screen.getByText(/kaynak payı/);
    expect(pre.tagName).toBe("PRE");
    expect(pre.textContent).toBe(rapor);
    expect(pre.querySelector("script")).toBeNull();
    expect(document.querySelector("script")).toBeNull();
    expect(screen.getByRole("img", { name: "Kare sayfası" }).getAttribute("src")).toBe(`/api/is/${AD}/medya/kareler`);
  });

  it("tukendi_kontrol_rapor_yok", () => {
    ciz(yanit({ asama: "uretim", durum: "hata", tukendi: true, adimlar: { ...isOrnegi().adimlar, kontrol: "hata" } }, { kontrol_raporu: null }));
    fireEvent.click(screen.getByRole("button", { name: "Raporu aç" }));
    expect(screen.getByText("rapor bilinmiyor")).toBeTruthy();
  });

  it("tukendi_kurgu", () => {
    ciz(yanit({ asama: "uretim", durum: "hata", tukendi: true, son_red: "kesim 2 kısa", adimlar: { ...isOrnegi().adimlar, kontrol: "bekliyor" } }));
    expect(screen.getByRole("status").textContent).toContain("Kurgu taslağı 3 kez reddedildi: kesim 2 kısa");
    expect(screen.queryByRole("button", { name: "Raporu aç" })).toBeNull();
    expect(screen.getByRole("button", { name: "Sürdür" })).toBeTruthy();
  });

  it("goruntu_yetersiz", () => {
    ciz(yanit({ asama: "metin_onayi", durum: "goruntu_yetersiz", hata: { adim: null, ileti: "çekim süresi yetersiz" } }));
    const serit = screen.getByRole("status");
    expect(serit.textContent).toContain("çekim süresi yetersiz");
    expect(serit.className).toContain("serit-gri");
    expect(screen.queryByRole("button", { name: "Sürdür" })).toBeNull();
    expect(screen.getByRole("link", { name: "Yeni keşif" })).toBeTruthy();
  });

  it("surdur_hatasi_gorunur", async () => {
    sahteFetch({ [SURDUR]: () => ({ durum: 409, govde: { hata: "iş sürdürülemez durumda" } }) });
    ciz(yanit({ asama: "uretim", durum: "durduruldu" }));
    fireEvent.click(screen.getByRole("button", { name: "Sürdür" }));
    await bekle();
    expect(screen.getByRole("alert").textContent).toBe("iş sürdürülemez durumda");
    expect((screen.getByRole("button", { name: "Sürdür" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("durdur_hatasi_gorunur", async () => {
    sahteFetch({ [DURDUR]: () => ({ durum: 409, govde: { hata: "durdurulacak çalışan ya da bekleyen bir iş yok" } }) });
    ciz(yanit({ asama: "uretim", durum: "calisiyor" }));
    fireEvent.click(screen.getByRole("button", { name: "⏸ Durdur" }));
    await bekle();
    expect(screen.getByRole("alert").textContent).toBe("durdurulacak çalışan ya da bekleyen bir iş yok");
  });

  it("cift_tik_tek_istek", async () => {
    const f = sahteFetch({ [SURDUR]: () => OK, [DURDUR]: () => OK });
    const { unmount } = ciz(yanit({ asama: "uretim", durum: "durduruldu" }));
    const d = screen.getByRole("button", { name: "Sürdür" });
    fireEvent.click(d);
    fireEvent.click(d);
    await bekle();
    expect(postlar(f)).toHaveLength(1);
    // Başarıdan sonra kayıt değişene dek kapalı kalır.
    expect((screen.getByRole("button", { name: "Sürdür" }) as HTMLButtonElement).disabled).toBe(true);
    unmount();
    ciz(yanit({ asama: "uretim", durum: "calisiyor" }));
    const k = screen.getByRole("button", { name: "⏸ Durdur" });
    fireEvent.click(k);
    fireEvent.click(k);
    await bekle();
    expect(postlar(f).filter((c) => c.yol === DURDUR)).toHaveLength(1);
  });

  it("kilitliyken_dugmeler_kapali", () => {
    const f = sahteFetch({});
    const kil = { kilitli: true, kilit_nedeni: "x" };
    const { unmount } = ciz(yanit({ asama: "uretim", durum: "calisiyor" }), [], () => {}, kil);
    expect((screen.getByRole("button", { name: "⏸ Durdur" }) as HTMLButtonElement).disabled).toBe(true);
    unmount();
    ciz(yanit({ asama: "uretim", durum: "durduruldu" }), [], () => {}, kil);
    const s = screen.getByRole("button", { name: "Sürdür" }) as HTMLButtonElement;
    expect(s.disabled).toBe(true);
    fireEvent.click(s);
    expect(postlar(f)).toHaveLength(0);
  });

  it("kayit_ekrani_baglar", async () => {
    const isi = (kayit: Parameters<typeof isOrnegi>[0]) => ({ durum: 200, govde: yanit(kayit) });
    sahteFetch({ [`/api/is/${AD}`]: () => isi({ asama: "uretim", durum: "calisiyor" }) });
    window.location.hash = `#/is/${AD}`;
    const sar = (k: ReactNode) => <UygulamaSaglayici durum={durumOrnegi()} yenile={() => {}}>{k}</UygulamaSaglayici>;
    const { unmount } = (await import("@testing-library/react")).render(sar(<KayitEkrani rota={{ tur: "is", ad: AD }} />));
    await bekle();
    expect(screen.getByRole("list", { name: "Adımlar" })).toBeTruthy();
    unmount();
    sahteFetch({ [`/api/is/${AD}`]: () => isi({ asama: "bitti", durum: "bitti", paket: "isler/x/paket" }) });
    (await import("@testing-library/react")).render(sar(<KayitEkrani rota={{ tur: "is", ad: AD }} />));
    await bekle();
    expect(document.querySelector("video")?.getAttribute("src")).toBe(`/api/is/${AD}/medya/video`);
  });
});
