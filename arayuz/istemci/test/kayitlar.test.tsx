import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useIs, useKesif } from "../src/kayitlar";
import { SahteEventSource, ekranCiz, isOrnegi, isYanitiOrnegi, kesifOrnegi, olayOrnegi, sahteFetch } from "./yardimci";

function IsProbe({ ad }: { ad: string }) {
  const k = useIs(ad);
  return (
    <div>
      {k.hata !== null && <p role="alert">{k.hata}</p>}
      <p data-testid="baslik">{k.veri?.kayit.baslik ?? "-"}</p>
    </div>
  );
}
function KesifProbe({ kimlik }: { kimlik: string }) {
  const k = useKesif(kimlik);
  return <p data-testid="girdi">{k.veri?.girdi ?? "-"}</p>;
}

const gets = (f: { cagrilar: { yol: string }[] }, yol: string) => f.cagrilar.filter((c) => c.yol === yol).length;
const ilerle = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  SahteEventSource.kur();
});
afterEach(() => vi.useRealTimers());

describe("kayitlar", () => {
  it("ilk_okuma_ve_sse_ile_yenileme", async () => {
    const f = sahteFetch({ "/api/is/x": () => ({ durum: 200, govde: isYanitiOrnegi({ kayit: isOrnegi({ baslik: "Başlık A" }) }) }) });
    const { getByTestId } = ekranCiz(<IsProbe ad="x" />);
    await ilerle(0);
    expect(getByTestId("baslik").textContent).toBe("Başlık A");
    expect(gets(f, "/api/is/x")).toBe(1);
    expect(SahteEventSource.son?.url).toBe("/api/is/x/olaylar");
    // 100 ms içinde 10 olay: en çok 1 ek GET
    for (let i = 1; i <= 10; i++) {
      act(() => SahteEventSource.son?.olay(olayOrnegi(i)));
      await ilerle(10);
    }
    await ilerle(2000);
    expect(gets(f, "/api/is/x")).toBe(2);
    // yeni olay, yeterince sonra: yine bir GET
    act(() => SahteEventSource.son?.olay(olayOrnegi(11)));
    await ilerle(600);
    expect(gets(f, "/api/is/x")).toBe(3);
  });

  it("kesif_ilk_okuma", async () => {
    const f = sahteFetch({ "/api/kesif/k1": () => ({ durum: 200, govde: kesifOrnegi({ girdi: "gta 6" }) }) });
    const { getByTestId } = ekranCiz(<KesifProbe kimlik="k1" />);
    await ilerle(0);
    expect(getByTestId("girdi").textContent).toBe("gta 6");
    expect(SahteEventSource.son?.url).toBe("/api/kesif/k1/olaylar");
    expect(gets(f, "/api/kesif/k1")).toBe(1);
  });

  it("liste_degisince_yenileme", async () => {
    const liste = (guncelleme: string) => ({
      isler: [{ ad: "x", aday: "a1", baslik: "b", tur: "t", oyun: isOrnegi().oyun, kesif: "k1", asama: "uretim" as const, durum: "calisiyor" as const, guncelleme }],
    });
    const f = sahteFetch({ "/api/is/x": () => ({ durum: 200, govde: isYanitiOrnegi() }) });
    const r = ekranCiz(<IsProbe ad="x" />, { durum: liste("2026-11-23T10:00:00.000Z") });
    await ilerle(0);
    expect(gets(f, "/api/is/x")).toBe(1);
    r.guncelle(liste("2026-11-23T10:00:00.000Z"));
    await ilerle(1000);
    expect(gets(f, "/api/is/x")).toBe(1);
    r.guncelle(liste("2026-11-23T10:00:05.000Z"));
    await ilerle(1000);
    expect(gets(f, "/api/is/x")).toBe(2);
  });

  it("bulunamadi_gorunur", async () => {
    sahteFetch({ "/api/is/x": () => ({ durum: 404, govde: { hata: "iş bulunamadı: x" } }) });
    const { getByRole } = ekranCiz(<IsProbe ad="x" />);
    await ilerle(0);
    expect(getByRole("alert").textContent).toBe("iş bulunamadı: x");
  });
});
