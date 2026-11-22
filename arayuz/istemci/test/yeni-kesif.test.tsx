import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { KayitEkrani } from "../src/bilesenler/KayitEkrani";
import { YeniKesif } from "../src/ekranlar/YeniKesif";
import { rotaCoz } from "../src/yonlendirme";
import { SahteEventSource, ekranCiz, kesifOrnegi, olayOrnegi, sahteFetch } from "./yardimci";

const turler = [
  { anahtar: "gizem", ad: "Gizem", aciklama: "Açıklanmayan gizemler", kilitli: false },
  { anahtar: "easter-egg", ad: "Easter egg", aciklama: "Gizlenmiş şakalar", kilitli: false },
  { anahtar: "ipucu", ad: "İpucu", aciklama: "yakında olan tür", kilitli: true },
];
const oturuyor = (p: Parameters<typeof kesifOrnegi>[0]) => kesifOrnegi({ girdi: "rdr2", ...p });
const bekle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

beforeEach(() => {
  SahteEventSource.kur();
  window.location.hash = "";
});

describe("yeni keşif ekranı", () => {
  it("kesif_calisiyor_sirada", async () => {
    const f = sahteFetch({ "/api/kesif/k1/iptal": () => ({ durum: 200, govde: {} }) });
    ekranCiz(<YeniKesif kesif={oturuyor({ durum: "calisiyor" })} />, { durum: { sira: { calisan: "is-x", bekleyenler: ["kesif:k1"] } } });
    expect(screen.getByText(/sırada — üretim bitince başlar/)).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "İptal" }));
    await bekle();
    expect(f.cagrilar.filter((c) => c.yontem === "POST").map((c) => c.yol)).toEqual(["/api/kesif/k1/iptal"]);
  });

  it("kesif_calisiyor_donen", () => {
    ekranCiz(<YeniKesif kesif={oturuyor({ durum: "calisiyor" })} />, { durum: { sira: { calisan: "kesif:k1", bekleyenler: [] } } });
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByText(/sırada/)).toBeNull();
    expect(screen.getByRole("button", { name: "İptal" })).toBeTruthy();
  });

  it("oyun_bekliyor", async () => {
    const f = sahteFetch({ "/api/kesif/k1/oyun": () => ({ durum: 202, govde: {} }) });
    const yenile = (): void => {};
    ekranCiz(
      <YeniKesif
        kesif={oturuyor({ durum: "oyun_bekliyor", oyun: null, belirsiz: [{ ad: "Red Dead Redemption", aciklama: "2010" }, { ad: "Red Dead Redemption 2", aciklama: "2018" }] })}
        yenile={yenile}
      />,
    );
    expect(screen.getByText("Hangisini kastettin?")).toBeTruthy();
    fireEvent.click(screen.getByText("Red Dead Redemption 2"));
    await bekle();
    const p = f.cagrilar.filter((c) => c.yontem === "POST");
    expect(p).toHaveLength(1);
    expect(p[0]?.yol).toBe("/api/kesif/k1/oyun");
    expect(p[0]?.govde).toEqual({ ad: "Red Dead Redemption 2" });
    expect(p[0]?.istek.headers.get("X-Arayuz")).toBe("1");
  });

  it("tur_bekliyor", async () => {
    const f = sahteFetch({ "/api/kesif/k1/tur": () => ({ durum: 202, govde: {} }) });
    let yenilendi = 0;
    ekranCiz(
      <YeniKesif
        kesif={oturuyor({ durum: "tur_bekliyor", oyun: { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: [], yayinci: "Rockstar Games" }, turler })}
        yenile={() => void yenilendi++}
      />,
    );
    const tanindi = screen.getByText(/Tanındı/).parentElement?.textContent ?? "";
    expect(tanindi).toContain("Red Dead Redemption 2");
    expect(tanindi).toContain("RDR2");
    expect(tanindi).toContain("Rockstar Games");
    expect(screen.getByText("yakında")).toBeTruthy();
    fireEvent.click(screen.getByText("İpucu"));
    await bekle();
    expect(f.cagrilar.filter((c) => c.yontem === "POST")).toHaveLength(0);
    fireEvent.click(screen.getByText("Easter egg"));
    fireEvent.click(screen.getByText("Easter egg"));
    await bekle();
    const p = f.cagrilar.filter((c) => c.yontem === "POST");
    expect(p).toHaveLength(1);
    expect(p[0]?.yol).toBe("/api/kesif/k1/tur");
    expect(p[0]?.govde).toEqual({ anahtar: "easter-egg" });
    expect(yenilendi).toBe(1);
  });

  it("taraniyor", () => {
    ekranCiz(<YeniKesif kesif={oturuyor({ durum: "taraniyor", secilen_tur: "gizem", turler })} olaylar={[olayOrnegi(1, { ileti: "<b>x</b>" }), olayOrnegi(2, { ileti: "ikinci" })]} />);
    expect(screen.getByText(/Gizem/)).toBeTruthy();
    expect(screen.getByText(/konular aranıyor/)).toBeTruthy();
    expect(screen.getByText(/<b>x<\/b>/)).toBeTruthy();
    expect(screen.getByText(/<b>x<\/b>/).querySelector("b")).toBeNull();
    expect(screen.getByText(/ikinci/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "İptal" })).toBeTruthy();
  });

  it("taraniyor_sirada: sırada bekleyen tarama dönen gösterge değil 'sırada' metni gösterir", () => {
    ekranCiz(<YeniKesif kesif={oturuyor({ durum: "taraniyor", secilen_tur: "gizem", turler })} />, { durum: { sira: { calisan: "is-x", bekleyenler: ["kesif:k1"] } } });
    expect(screen.getByText(/sırada — üretim bitince başlar/)).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText(/konular aranıyor/)).toBeNull();
    expect(screen.getByRole("button", { name: "İptal" })).toBeTruthy();
  });

  it("taraniyor_bekleyenlerde_degil: dönen gösterge kalır", () => {
    ekranCiz(<YeniKesif kesif={oturuyor({ durum: "taraniyor", secilen_tur: "gizem", turler })} />, { durum: { sira: { calisan: "kesif:k1", bekleyenler: ["kesif:baska"] } } });
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.getByText(/konular aranıyor/)).toBeTruthy();
    expect(screen.queryByText(/sırada/)).toBeNull();
  });

  it("yayinci_yok: sarkan ayraç yazılmaz", () => {
    const oyun = { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: [], yayinci: null };
    ekranCiz(<YeniKesif kesif={oturuyor({ durum: "tur_bekliyor", oyun, turler })} />);
    const satir = document.querySelector(".tanindi")!;
    expect(satir.textContent).toBe("✓ Tanındı: Red Dead Redemption 2 (RDR2)");
  });

  it("kesif_hata", () => {
    ekranCiz(<YeniKesif kesif={oturuyor({ durum: "hata", hata: "ajan yanıt vermedi" })} />);
    const kutu = screen.getByText("ajan yanıt vermedi");
    expect(kutu.className).toContain("hata-kutusu");
    expect(screen.getByRole("button", { name: "Yeni keşif" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Yeni keşif" }));
    expect(window.location.hash).toBe("#/yeni");
  });

  it("kesif_iptal_gri", () => {
    ekranCiz(<YeniKesif kesif={oturuyor({ durum: "hata", hata: "tarama aşaması iptal edildi" })} />);
    expect((screen.getByText("iptal edildi").parentElement as HTMLElement).className).toContain("iptal-kutusu");
    expect(document.querySelector(".hata-kutusu")).toBeNull();
  });

  it("kesif_iptal_gri_baska_asama", () => {
    ekranCiz(<YeniKesif kesif={oturuyor({ durum: "hata", hata: "başlangıç aşaması iptal edildi" })} />);
    expect(screen.getByText("iptal edildi")).toBeTruthy();
    expect(document.querySelector(".hata-kutusu")).toBeNull();
  });

  it("basaridan_sonra_kilit_kayit_degisene_dek", async () => {
    const f = sahteFetch({ "/api/kesif/k1/tur": () => ({ durum: 200, govde: {} }) });
    const k = oturuyor({ durum: "tur_bekliyor", turler });
    ekranCiz(<YeniKesif kesif={k} />);
    fireEvent.click(screen.getByText("Easter egg"));
    await bekle();
    fireEvent.click(screen.getByText("Easter egg"));
    await bekle();
    expect(f.cagrilar.filter((c) => c.yontem === "POST")).toHaveLength(1);
    expect((screen.getByText("Easter egg").closest("button") as HTMLButtonElement).disabled).toBe(true);
  });

  it("ara_gonderir_ve_yonlendirir", async () => {
    const f = sahteFetch({ "/api/kesif": () => ({ durum: 202, govde: kesifOrnegi({ kimlik: "k7", durum: "calisiyor" }) }) });
    ekranCiz(<YeniKesif />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "  rdr2 " } });
    fireEvent.click(screen.getByRole("button", { name: "Ara" }));
    fireEvent.click(screen.getByRole("button", { name: "Ara" }));
    await waitFor(() => expect(window.location.hash).toBe("#/kesif/k7"));
    const p = f.cagrilar.filter((c) => c.yontem === "POST");
    expect(p).toHaveLength(1);
    expect(p[0]?.govde).toEqual({ oyun_adi: "rdr2" });
  });

  it("ara_hata_gorunur", async () => {
    sahteFetch({ "/api/kesif": () => ({ durum: 400, govde: { hata: "oyun adı boş" } }) });
    ekranCiz(<YeniKesif onekOyun="x" />);
    fireEvent.click(screen.getByRole("button", { name: "Ara" }));
    expect((await screen.findByRole("alert")).textContent).toContain("oyun adı boş");
    expect(window.location.hash).toBe("");
  });

  it("sekmeler", () => {
    ekranCiz(<YeniKesif />);
    expect(screen.getByText("Oyun")).toBeTruthy();
    expect(screen.getByText("🔒 Film").getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText("🔒 Dizi").getAttribute("aria-disabled")).toBe("true");
  });

  it("onek_oyun_dolu", () => {
    ekranCiz(<YeniKesif onekOyun="Red Dead Redemption 2" />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("Red Dead Redemption 2");
  });

  it("bos_metinde_ara_kapali", () => {
    ekranCiz(<YeniKesif />);
    expect((screen.getByRole("button", { name: "Ara" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("disk_az_ara_kapali", () => {
    const f = sahteFetch({ "/api/kesif": () => ({ durum: 202, govde: kesifOrnegi() }) });
    ekranCiz(<YeniKesif onekOyun="Red Dead Redemption 2" />, { durum: { disk_bos_gb: 1 } });
    const d = screen.getByRole("button", { name: "Ara" }) as HTMLButtonElement;
    expect(d.disabled).toBe(true);
    fireEvent.click(d);
    expect(f.cagrilar).toHaveLength(0);
  });

  it("kilitliyken_dugmeler_kapali", () => {
    const k = { kilitli: true, kilit_nedeni: "x" };
    ekranCiz(<YeniKesif onekOyun="a" />, { durum: k });
    expect((screen.getByRole("button", { name: "Ara" }) as HTMLButtonElement).disabled).toBe(true);
    ekranCiz(<YeniKesif kesif={oturuyor({ durum: "tur_bekliyor", turler })} />, { durum: k });
    expect((screen.getByText("Easter egg").closest("button") as HTMLButtonElement).disabled).toBe(true);
    ekranCiz(<YeniKesif kesif={oturuyor({ durum: "taraniyor", secilen_tur: "gizem", turler })} />, { durum: k });
    expect((screen.getByRole("button", { name: "İptal" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("kayit_ekrani_baglar", async () => {
    sahteFetch({ "/api/kesif/k1": () => ({ durum: 200, govde: oturuyor({ durum: "tur_bekliyor", turler }) }) });
    ekranCiz(<KayitEkrani rota={rotaCoz("#/kesif/k1")} />, { hash: "#/kesif/k1" });
    expect(await screen.findByText("Easter egg")).toBeTruthy();
    expect(screen.getByText(/Tanındı/)).toBeTruthy();
  });

  it("kayit_ekrani_yeni_onek", () => {
    ekranCiz(<KayitEkrani rota={rotaCoz("#/yeni?oyun=Bigfoot")} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("Bigfoot");
  });
});
