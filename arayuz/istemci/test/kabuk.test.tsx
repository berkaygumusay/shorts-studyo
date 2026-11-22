import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useUygulama } from "../src/durum";
import { KILIT_PERDESI_ILETISI, isEtiketi, kesifEtiketi, tarihBicimi } from "../src/metinler";
import { rotaCoz, rotaYaz } from "../src/yonlendirme";
import { Uygulama } from "../src/uygulama";
import { SahteEventSource, durumOrnegi, ekranCiz, isOrnegi, kesifOrnegi, sahteFetch } from "./yardimci";

const ilerle = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const durumYolu = (d: Partial<ReturnType<typeof durumOrnegi>>) => ({ "/api/durum": () => ({ durum: 200, govde: durumOrnegi(d) }) });

const iss = (ad: string, p: Record<string, unknown> = {}) => ({
  ad,
  aday: "a1",
  baslik: `Konu ${ad}`,
  tur: "easter-egg",
  oyun: isOrnegi().oyun,
  kesif: "k1",
  asama: "uretim" as const,
  durum: "calisiyor" as const,
  guncelleme: "2026-11-23T10:00:00.000Z",
  ...p,
});

describe("kabuk (sahte zamanlayıcı)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.location.hash = "";
  });
  afterEach(() => vi.useRealTimers());

  it("durum_3sn_yoklanir", async () => {
    const f = sahteFetch(durumYolu({}));
    const say = () => f.cagrilar.filter((c) => c.yol === "/api/durum").length;
    render(<Uygulama />);
    await ilerle(0);
    expect(say()).toBe(1);
    await ilerle(2999);
    expect(say()).toBe(1);
    await ilerle(1);
    expect(say()).toBe(2);
    await ilerle(3000);
    expect(say()).toBe(3);
  });

  it("kilit_perdesi", async () => {
    sahteFetch(durumYolu({ kilitli: true, kilit_nedeni: "ajan ayar.json'a dokundu" }));
    render(<Uygulama />);
    await ilerle(0);
    const perde = screen.getByRole("alertdialog");
    expect(perde.textContent).toContain("ajan ayar.json'a dokundu");
    expect(perde.textContent).toContain(KILIT_PERDESI_ILETISI);
    expect(document.body.textContent?.toLowerCase()).not.toContain("yeniden başlat");
  });

  it("kilitsiz_perde_yok", async () => {
    sahteFetch(durumYolu({}));
    render(<Uygulama />);
    await ilerle(0);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("disk_uyarisi", async () => {
    for (const [gb, var_] of [[1.5, true], [1.9, true], [2.0, false], [50, false]] as const) {
      sahteFetch(durumYolu({ disk_bos_gb: gb }));
      const { unmount } = render(<Uygulama />);
      await ilerle(0);
      expect(screen.queryByText(/disk az/i) !== null, `disk ${gb}`).toBe(var_);
      unmount();
    }
  });

  it("sahte_ajan_rozeti", async () => {
    sahteFetch(durumYolu({ ajan: "sahte" }));
    const a = render(<Uygulama />);
    await ilerle(0);
    expect(screen.getByText("sahte ajan")).toBeTruthy();
    a.unmount();
    sahteFetch(durumYolu({ ajan: "gercek" }));
    render(<Uygulama />);
    await ilerle(0);
    expect(screen.queryByText("sahte ajan")).toBeNull();
  });

  it("ulasilamiyor_seridi", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("failed");
    });
    render(<Uygulama />);
    await ilerle(0);
    expect(screen.getByText("sunucuya ulaşılamıyor")).toBeTruthy();
    sahteFetch(durumYolu({}));
    await ilerle(3000);
    expect(screen.queryByText("sunucuya ulaşılamıyor")).toBeNull();
  });

  it("yavas_sunucuda_istek_yigilmaz", async () => {
    let cagri = 0;
    let coz: (() => void) | undefined;
    vi.stubGlobal("fetch", () => {
      cagri++;
      return new Promise<Response>((r) => {
        coz = () => r(new Response(JSON.stringify(durumOrnegi({ ajan: "gercek", disk_bos_gb: 1 })), { status: 200 }));
      });
    });
    render(<Uygulama />);
    await ilerle(4000);
    expect(cagri).toBe(1);
    await ilerle(3000);
    expect(cagri).toBe(1);
    await act(async () => coz?.());
    await ilerle(0);
    expect(screen.getByText(/disk az/i)).toBeTruthy();
    await ilerle(3000);
    expect(cagri).toBe(2);
  });

  it("takili_sunucu_zaman_asimi", async () => {
    vi.stubGlobal(
      "fetch",
      (_y: unknown, init?: RequestInit) =>
        new Promise<Response>((_r, red) => init?.signal?.addEventListener("abort", () => red(new DOMException("abort", "AbortError")))),
    );
    render(<Uygulama />);
    await ilerle(9000);
    expect(screen.queryByText("sunucuya ulaşılamıyor")).toBeNull();
    await ilerle(1500);
    expect(screen.getByText("sunucuya ulaşılamıyor")).toBeTruthy();
  });

  it("hata_ve_ulasilamiyor_ayni_anda_gorunmez", async () => {
    sahteFetch({ "/api/durum": () => ({ durum: 403, govde: { hata: "oturum gerekli" } }) });
    render(<Uygulama />);
    await ilerle(0);
    expect(screen.getByText(/oturum yok/)).toBeTruthy();
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("x");
    });
    await ilerle(3000);
    expect(screen.getByText("sunucuya ulaşılamıyor")).toBeTruthy();
    expect(screen.queryByText(/oturum yok/)).toBeNull();
  });

  it("galeri_todolar_soluk", async () => {
    sahteFetch(durumYolu({}));
    render(<Uygulama />);
    await ilerle(0);
    const galeri = screen.getByText("Galeri");
    const todo = screen.getByText("Todolar · Plan 3");
    for (const e of [galeri, todo]) {
      expect(e.closest("a")).toBeNull();
      expect(e.closest("button")).toBeNull();
      expect(e.closest(".soluk")).not.toBeNull();
      expect(e.closest("[aria-disabled='true']")).not.toBeNull();
    }
  });

  it("liste_durum_noktalari", async () => {
    sahteFetch(
      durumYolu({
        kesifler: [{ kimlik: "k1", girdi: "gta 6", durum: "hata", oyun: kesifOrnegi().oyun, olusturma: "2026-11-23T10:00:00.000Z" }],
        isler: [iss("a", { durum: "hata" }), iss("b", { durum: "durduruldu" }), iss("c", { durum: "yarida" }), iss("d")],
      }),
    );
    render(<Uygulama />);
    await ilerle(0);
    const nokta = (ad: string) => screen.getByRole("link", { name: new RegExp(ad) }).querySelector(".nokta");
    expect(nokta("GTA 6")?.className).toContain("hata");
    expect(nokta("Konu a")?.className).toContain("hata");
    expect(nokta("Konu b")?.className).toContain("uyari");
    expect(nokta("Konu c")?.className).toContain("uyari");
    expect(nokta("Konu d")?.className).not.toMatch(/hata|uyari/);
  });
});

describe("kabuk (gerçek zamanlayıcı)", () => {
  beforeEach(() => {
    window.location.hash = "";
  });

  it("liste_kesif_ve_isler", async () => {
    SahteEventSource.kur();
    sahteFetch({
      ...durumYolu({
        kesifler: [{ kimlik: "k1", girdi: "gta 6", durum: "konu_bekliyor", oyun: { ad: "Grand Theft Auto VI", kisa_ad: "GTA 6", takma_adlar: [], yayinci: "R" }, olusturma: "2026-11-23T10:00:00.000Z" }],
        isler: [iss("eski", { guncelleme: "2026-11-23T09:00:00.000Z" }), iss("yeni", { guncelleme: "2026-11-23T11:00:00.000Z", asama: "bitti", durum: "bitti" })],
      }),
      "/api/is/eski": () => ({ durum: 404, govde: { hata: "yok" } }),
    });
    render(<Uygulama />);
    await screen.findByText("Konu yeni");
    expect(screen.getByRole("link", { name: /Yeni keşif/ })).toBeTruthy();
    expect(screen.getByText("Sürenler")).toBeTruthy();
    expect(screen.getByText("paketlendi")).toBeTruthy();
    expect(screen.getByText("konu seçimi")).toBeTruthy();
    const basliklar = screen.getAllByRole("link").map((a) => a.textContent ?? "");
    expect(basliklar.findIndex((t) => t.includes("Konu yeni"))).toBeLessThan(basliklar.findIndex((t) => t.includes("Konu eski")));
    fireEvent.click(screen.getByRole("link", { name: /Konu eski/ }));
    await vi.waitFor(() => expect(window.location.hash).toBe("#/is/eski"));
    await vi.waitFor(() => expect(screen.getByRole("link", { name: /Konu eski/ }).getAttribute("aria-current")).toBe("page"));
    expect(screen.getByRole("link", { name: /Konu yeni/ }).getAttribute("aria-current")).toBeNull();
  });

  it("agent_metni_html_olmaz", async () => {
    sahteFetch(durumYolu({ isler: [iss("x", { baslik: "<img src=x onerror=alert(1)>" })] }));
    render(<Uygulama />);
    await screen.findByText("<img src=x onerror=alert(1)>");
    expect(document.querySelector("img")).toBeNull();
  });

  it("use_uygulama_kilitli_ve_disk_az", () => {
    function Prob() {
      const u = useUygulama();
      return <p>{`kilitli=${u.kilitli} diskAz=${u.diskAz}`}</p>;
    }
    ekranCiz(<Prob />, { durum: { kilitli: true, disk_bos_gb: 1.9 } });
    expect(screen.getByText("kilitli=true diskAz=true")).toBeTruthy();
  });
});

describe("rota ve metinler", () => {
  it("rota_cozumu", () => {
    expect(rotaCoz("#/is/../x")).toEqual({ tur: "yeni" });
    expect(rotaCoz("#/is/Buyuk")).toEqual({ tur: "yeni" });
    expect(rotaCoz("#/is/ornek-1")).toEqual({ tur: "is", ad: "ornek-1" });
    expect(rotaCoz("#/kesif/k1")).toEqual({ tur: "kesif", kimlik: "k1" });
    expect(rotaCoz("#/yeni?oyun=Red%20Dead")).toEqual({ tur: "yeni", oyun: "Red Dead" });
    expect(rotaCoz("")).toEqual({ tur: "yeni" });
    expect(rotaCoz("#/yeni?oyun=%E0%A4%A")).toEqual({ tur: "yeni" });
  });

  it("rota_yaz_gidis_donus", () => {
    for (const r of [{ tur: "yeni" }, { tur: "yeni", oyun: "Red Dead" }, { tur: "kesif", kimlik: "k1" }, { tur: "is", ad: "a-1" }] as const) {
      expect(rotaCoz(rotaYaz(r))).toEqual(r);
    }
  });

  it("etiketler", () => {
    const i = (a: Parameters<typeof isOrnegi>[0]) => isEtiketi(isOrnegi(a));
    expect(i({ durum: "bitti", asama: "bitti" })).toBe("paketlendi");
    expect(i({ durum: "bekliyor", asama: "metin_onayi" })).toBe("metin onayı");
    expect(i({ durum: "calisiyor", asama: "uretim" })).toBe("üretimde");
    expect(i({ durum: "sirada", asama: "uretim" })).toBe("sırada");
    expect(kesifEtiketi(kesifOrnegi({ durum: "konu_bekliyor" }))).toBe("konu seçimi");
  });

  it("tarih_tr", () => {
    expect(tarihBicimi("2026-11-23T10:00:00.000Z")).toMatch(/2026/);
    expect(tarihBicimi("bozuk")).toBe("bozuk");
  });
});
