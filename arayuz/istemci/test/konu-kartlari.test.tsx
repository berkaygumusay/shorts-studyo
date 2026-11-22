import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { KayitEkrani } from "../src/bilesenler/KayitEkrani";
import { KonuKartlari } from "../src/ekranlar/KonuKartlari";
import type { Konu } from "../src/tipler";
import { rotaCoz } from "../src/yonlendirme";
import { SahteEventSource, durumOrnegi, ekranCiz, isOrnegi, kesifOrnegi, sahteFetch } from "./yardimci";

const turler = [{ anahtar: "easter-egg", ad: "Easter egg", aciklama: "Gizlenmiş şakalar", kilitli: false }];
const video = (id: string, baslik: string, kanal: string, url = `https://www.youtube.com/watch?v=${id}`) => ({ id, url, baslik, kanal, kanal_kimligi: null, sure: null });
const konu = (p: Partial<Konu>): Konu => ({
  aday: "gta6--a",
  baslik: "Konu A",
  aciklama: "Açıklama A",
  videolar: [video("KdiQCp0mqqk", "Video A1", "Kanal 1"), video("AAAAAAAAAAA", "Video A2", "Kanal 2")],
  ek_kaynaklar: ["https://wiki.example/a"],
  video_kaynak: 2,
  tiklanabilir: true,
  neden_tiklanamaz: null,
  surprizbozan: false,
  onerilen: false,
  ...p,
});
const uc = [
  konu({ aday: "gta6--a", baslik: "Konu A", onerilen: true }),
  konu({ aday: "gta6--b", baslik: "Konu B", aciklama: "Açıklama B", surprizbozan: true, ek_kaynaklar: [] }),
  konu({ aday: "gta6--c", baslik: "Konu C", aciklama: "Açıklama C", tiklanabilir: false, neden_tiklanamaz: "tek kanal — üretilemez", video_kaynak: 1 }),
];
const bekleyen = (konular: Konu[], p: Parameters<typeof kesifOrnegi>[0] = {}) =>
  kesifOrnegi({ durum: "konu_bekliyor", secilen_tur: "easter-egg", turler, konular, ...p });
const bekle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const postlar = (f: { cagrilar: { yontem: string; yol: string }[] }) => f.cagrilar.filter((c) => c.yontem === "POST");
const devam = () => screen.getAllByRole("button", { name: "Bu konuyla devam" }) as HTMLButtonElement[];
const IS_YANITI = { durum: 202, govde: isOrnegi({ aday: "gta6--a" }) };
const durumdaIs = (guncelleme: string, ad: string, aday = "gta6--a") =>
  durumOrnegi({ isler: [{ ad, aday, baslik: "b", tur: "t", oyun: isOrnegi().oyun, kesif: "k1", asama: "hazirlik", durum: "sirada", guncelleme }] });

beforeEach(() => {
  SahteEventSource.kur();
  window.location.hash = "";
});

describe("konu kartları", () => {
  it("konu_bekliyor", () => {
    ekranCiz(<KonuKartlari kesif={bekleyen(uc, { reddedilen: [{ baslik: "Eski konu", neden: "kaynak yok" }] })} />);
    expect(screen.getByText("GTA 6 · Easter egg — bir konu seç")).toBeTruthy();
    expect(devam()).toHaveLength(2);
    expect(screen.getByText("Açıklama A")).toBeTruthy();
    expect(screen.getAllByText("2 kanal", { selector: "button" })).toHaveLength(2);
    expect(screen.getAllByText("+1 kaynak")).toHaveLength(2);
    expect(screen.getByText("önerilen")).toBeTruthy();
    expect(screen.getByText("sürprizbozan")).toBeTruthy();
    const c = screen.getByText("Konu C").closest("article") as HTMLElement;
    expect(c.textContent).toContain("tek kanal — üretilemez");
    expect(c.querySelector("button")).toBeNull();
    const det = screen.getByText("Eski konu").closest("details");
    expect(det).toBeTruthy();
    expect(det?.textContent).toContain("kaynak yok");
  });

  it("kaynak_rozeti_videolari_acar", () => {
    ekranCiz(<KonuKartlari kesif={bekleyen(uc)} />);
    expect(screen.queryByText("Video A1")).toBeNull();
    fireEvent.click(screen.getAllByText("2 kanal")[0]!);
    expect(screen.getByText("Video A1")).toBeTruthy();
    expect(screen.getByText(/Kanal 2/)).toBeTruthy();
    const a = screen.getByText("Video A1").closest("a") as HTMLAnchorElement;
    expect(a.getAttribute("href")).toBe("https://www.youtube.com/watch?v=KdiQCp0mqqk");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    const img = document.querySelector("article img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("https://i.ytimg.com/vi/KdiQCp0mqqk/mqdefault.jpg");
  });

  it("kart_tiklamasi_onaylamaz", async () => {
    const f = sahteFetch({
      "/api/kesif/k1/konu": () => IS_YANITI,
      "/api/durum": () => ({ durum: 200, govde: durumdaIs("2026-11-23T10:00:00.000Z", "gta6-konu-a") }),
    });
    ekranCiz(<KonuKartlari kesif={bekleyen(uc)} />);
    fireEvent.click(screen.getByText("Konu A"));
    fireEvent.click(screen.getByText("Açıklama A"));
    await bekle();
    expect(postlar(f)).toHaveLength(0);
    fireEvent.click(devam()[0]!);
    await bekle();
    expect(postlar(f).map((c) => c.yol)).toEqual(["/api/kesif/k1/konu"]);
    expect(f.cagrilar.find((c) => c.yontem === "POST")?.govde).toEqual({ aday: "gta6--a" });
    expect(window.location.hash).toBe("#/is/gta6-konu-a");
  });

  it("yonlenme_en_yeni_is", async () => {
    sahteFetch({
      "/api/kesif/k1/konu": () => IS_YANITI,
      "/api/durum": () => ({
        durum: 200,
        govde: durumOrnegi({
          isler: [
            ...durumdaIs("2026-11-23T09:00:00.000Z", "eski-is").isler,
            ...durumdaIs("2026-11-23T11:00:00.000Z", "yeni-is").isler,
            ...durumdaIs("2026-11-23T12:00:00.000Z", "baska-aday", "gta6--z").isler,
          ],
        }),
      }),
    });
    ekranCiz(<KonuKartlari kesif={bekleyen(uc)} />);
    fireEvent.click(devam()[0]!);
    await bekle();
    expect(window.location.hash).toBe("#/is/yeni-is");
  });

  it("cift_tik_tek_istek", async () => {
    const f = sahteFetch({
      "/api/kesif/k1/konu": () => IS_YANITI,
      "/api/durum": () => ({ durum: 200, govde: durumdaIs("2026-11-23T10:00:00.000Z", "gta6-konu-a") }),
    });
    ekranCiz(<KonuKartlari kesif={bekleyen(uc)} />);
    fireEvent.click(devam()[0]!);
    fireEvent.click(devam()[0]!);
    expect(devam().every((d) => d.disabled)).toBe(true);
    await bekle();
    expect(postlar(f)).toHaveLength(1);
  });

  it("tiklanabilir_konu_yok", () => {
    const yalniz = [konu({ aday: "gta6--c", baslik: "Konu C", tiklanabilir: false, neden_tiklanamaz: "tek kanal" }), konu({ aday: "gta6--d", baslik: "Konu D", tiklanabilir: false, neden_tiklanamaz: "kaynak yok" })];
    ekranCiz(<KonuKartlari kesif={bekleyen(yalniz)} />);
    expect(screen.getByText(/İki kaynaklı konu bulunamadı/)).toBeTruthy();
    expect(screen.getByText("Konu C")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Bu konuyla devam" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Aynı oyunla yeni keşif" }));
    expect(window.location.hash).toBe("#/yeni?oyun=Grand%20Theft%20Auto%20VI");
  });

  it("disk_az_devam_kapali", () => {
    ekranCiz(<KonuKartlari kesif={bekleyen(uc)} />, { durum: { disk_bos_gb: 1 } });
    expect(devam().every((d) => d.disabled)).toBe(true);
    expect(screen.getByText(/Disk alanı az/)).toBeTruthy();
  });

  it("kilitliyken_dugmeler_kapali", () => {
    ekranCiz(<KonuKartlari kesif={bekleyen(uc)} />, { durum: { kilitli: true, kilit_nedeni: "x" } });
    expect(devam().every((d) => d.disabled)).toBe(true);
  });

  it("konu_hatasi_gorunur", async () => {
    const f = sahteFetch({ "/api/kesif/k1/konu": () => ({ durum: 422, govde: { hata: "tek kanal" } }) });
    ekranCiz(<KonuKartlari kesif={bekleyen(uc)} />);
    fireEvent.click(devam()[0]!);
    await bekle();
    expect(screen.getByRole("alert").textContent).toBe("tek kanal");
    expect(window.location.hash).toBe("");
    expect(devam().every((d) => !d.disabled)).toBe(true);
    expect(postlar(f)).toHaveLength(1);
  });

  it("is_listede_yok_iletisi", async () => {
    sahteFetch({ "/api/kesif/k1/konu": () => IS_YANITI, "/api/durum": () => ({ durum: 200, govde: durumOrnegi() }) });
    ekranCiz(<KonuKartlari kesif={bekleyen(uc)} />);
    fireEvent.click(devam()[0]!);
    await bekle();
    expect(screen.getByRole("alert").textContent).toMatch(/kenar listesi/);
    expect(window.location.hash).toBe("");
  });

  it("durum_hatasi_sunucu_metniyle_gorunur", async () => {
    const kilit = "sunucu kilitli: korunan dosyalar değişti; isler/.arayuz.kilitli dosyasını incele, sil, sonra aç";
    sahteFetch({ "/api/kesif/k1/konu": () => IS_YANITI, "/api/durum": () => ({ durum: 423, govde: { hata: kilit } }) });
    ekranCiz(<KonuKartlari kesif={bekleyen(uc)} />);
    fireEvent.click(devam()[0]!);
    await bekle();
    expect(screen.getByRole("alert").textContent).toBe(kilit);
    expect(window.location.hash).toBe("");
  });

  it("yoklama_202_yanitindaki_adayi_kullanir", async () => {
    sahteFetch({
      "/api/kesif/k1/konu": () => ({ durum: 202, govde: isOrnegi({ aday: "gta6--b" }) }),
      "/api/durum": () => ({ durum: 200, govde: durumOrnegi({ isler: [...durumdaIs("2026-11-23T10:00:00.000Z", "is-a", "gta6--a").isler, ...durumdaIs("2026-11-23T09:00:00.000Z", "is-b", "gta6--b").isler] }) }),
    });
    ekranCiz(<KonuKartlari kesif={bekleyen(uc)} />);
    fireEvent.click(devam()[0]!);
    await bekle();
    expect(window.location.hash).toBe("#/is/is-b");
  });

  it("guvenilmez_baglanti_duz_metin", () => {
    const kotu = konu({
      aday: "gta6--k",
      baslik: "Kötü",
      videolar: [video("kötü", "Tuzak video", "Kanal X", "javascript:alert(1)")],
      ek_kaynaklar: ["http://x"],
      video_kaynak: 1,
    });
    ekranCiz(<KonuKartlari kesif={bekleyen([kotu])} />);
    fireEvent.click(screen.getByText("1 kanal"));
    expect(document.querySelector("a")).toBeNull();
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getByText(/Tuzak video/)).toBeTruthy();
    expect(screen.getByText(/javascript:alert\(1\)/)).toBeTruthy();
  });

  it("kayit_ekrani_baglar", async () => {
    sahteFetch({ "/api/kesif/k1": () => ({ durum: 200, govde: bekleyen(uc) }) });
    ekranCiz(<KayitEkrani rota={rotaCoz("#/kesif/k1")} />, { hash: "#/kesif/k1" });
    expect(await screen.findByText("GTA 6 · Easter egg — bir konu seç")).toBeTruthy();
  });
});
