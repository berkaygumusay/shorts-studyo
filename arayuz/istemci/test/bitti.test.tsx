import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Bitti } from "../src/ekranlar/Bitti";
import { SahteEventSource, ekranCiz, isOrnegi, isYanitiOrnegi, sahteFetch } from "./yardimci";

const AD = "gta6-ghost";
const PAKET = "isler/gta6-ghost/paket";
const bekle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const ciz = (p: Parameters<typeof isYanitiOrnegi>[0] = {}) =>
  ekranCiz(
    <Bitti
      ad={AD}
      is={isYanitiOrnegi({
        kayit: isOrnegi({ asama: "bitti", durum: "bitti", paket: PAKET }),
        ekran_yazilari: ["<b>GECE 3:00</b>", "Rockstar sustu"],
        yayin: { basliklar: ["Başlık bir", "Başlık <i>iki</i>", "Başlık üç"], aciklama: "Açıklama <u>metni</u>", sabit_yorum: "Pinli yorum metni" },
        ...p,
      })}
      olaylar={[]}
      yenile={() => {}}
    />,
  );

beforeEach(() => {
  SahteEventSource.kur();
});

describe("bitmiş iş", () => {
  it("baslikta_katalog_adi", async () => {
    sahteFetch({ "/api/turler": () => ({ durum: 200, govde: [{ anahtar: "easter-egg", ad: "Easter egg", aciklama: "x", uretilebilir: true }] }) });
    ciz();
    await bekle();
    expect(screen.getByText("Örnek konu · GTA 6 · Easter egg")).toBeTruthy();
  });

  it("bitti_gorunumu", async () => {
    const yaz = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText: yaz } });
    ciz();
    const v = document.querySelector("video")!;
    expect(v.getAttribute("src")).toBe(`/api/is/${AD}/medya/video`);
    expect(v.hasAttribute("controls")).toBe(true);
    expect(screen.getByRole("img", { name: "Kanca karesi" }).getAttribute("src")).toBe(`/api/is/${AD}/medya/kanca`);
    expect(screen.getByRole("img", { name: "Kare sayfası" }).getAttribute("src")).toBe(`/api/is/${AD}/medya/kareler`);
    expect(screen.getByText("Ajanın yazdığı, onaydan geçmeyen metinler")).toBeTruthy();
    for (const m of ["<b>GECE 3:00</b>", "Rockstar sustu", "Başlık bir", "Başlık <i>iki</i>", "Başlık üç", "Açıklama <u>metni</u>", "Pinli yorum metni"]) expect(screen.getByText(m)).toBeTruthy();
    expect(document.querySelector("li b, li i, p u")).toBeNull();
    expect(screen.getByText(PAKET).tagName).toBe("CODE");
    fireEvent.click(screen.getByRole("button", { name: "Kopyala" }));
    await bekle();
    expect(yaz).toHaveBeenCalledWith(PAKET);
    expect(screen.getByText("Kopyalandı")).toBeTruthy();
  });

  it("panoya_erisilemiyor", async () => {
    vi.stubGlobal("navigator", {});
    ciz();
    fireEvent.click(screen.getByRole("button", { name: "Kopyala" }));
    await bekle();
    expect(screen.getByRole("alert").textContent).toContain("Kopyalanamadı");
  });

  it("pano_reddederse", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: async () => Promise.reject(new Error("izin yok")) } });
    ciz();
    fireEvent.click(screen.getByRole("button", { name: "Kopyala" }));
    await bekle();
    expect(screen.getByRole("alert").textContent).toContain("Kopyalanamadı");
  });

  it("yayin_yok", () => {
    ciz({ yayin: null, ekran_yazilari: [] });
    expect(screen.getByText("yayın metni bilinmiyor")).toBeTruthy();
  });
});
