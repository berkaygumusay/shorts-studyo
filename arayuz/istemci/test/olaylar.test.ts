import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useOlaylar } from "../src/olaylar";
import { SahteEventSource, olayOrnegi } from "./yardimci";

beforeEach(() => {
  vi.useFakeTimers();
  SahteEventSource.kur();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("olaylar", () => {
  it("olay_adli_olay_dinlenir", () => {
    const { result } = renderHook(() => useOlaylar("/api/is/x/olaylar"));
    const es = SahteEventSource.son;
    expect(es?.url).toBe("/api/is/x/olaylar");
    act(() => es?.ac());
    expect(result.current.bagli).toBe(true);
    act(() => es?.olay(olayOrnegi(1)));
    expect(result.current.olaylar.map((o) => o.sira)).toEqual([1]);
  });

  it("yeniden_baglanir_sonra_ile", () => {
    renderHook(() => useOlaylar("/api/is/x/olaylar"));
    const ilk = SahteEventSource.son;
    act(() => ilk?.ac());
    act(() => {
      for (let i = 1; i <= 7; i++) ilk?.olay(olayOrnegi(i));
    });
    act(() => ilk?.kopar());
    expect(ilk?.kapali).toBe(true);
    expect(SahteEventSource.tum).toHaveLength(1);
    act(() => void vi.advanceTimersByTime(999));
    expect(SahteEventSource.tum).toHaveLength(1);
    act(() => void vi.advanceTimersByTime(1));
    const ikinci = SahteEventSource.son;
    expect(ikinci?.url).toBe("/api/is/x/olaylar?sonra=7");
    act(() => ikinci?.kopar());
    act(() => void vi.advanceTimersByTime(1999));
    expect(SahteEventSource.tum).toHaveLength(2);
    act(() => void vi.advanceTimersByTime(1));
    expect(SahteEventSource.tum).toHaveLength(3);
    // açılınca geri çekilme sıfırlanır
    act(() => SahteEventSource.son?.ac());
    act(() => SahteEventSource.son?.kopar());
    act(() => void vi.advanceTimersByTime(1000));
    expect(SahteEventSource.tum).toHaveLength(4);
  });

  it("geri_cekilme_30_sn_ustu_olmaz", () => {
    renderHook(() => useOlaylar("/api/is/x/olaylar"));
    let beklenen = 1;
    for (let i = 0; i < 8; i++) {
      act(() => SahteEventSource.son?.kopar());
      const once = SahteEventSource.tum.length;
      act(() => void vi.advanceTimersByTime(Math.min(beklenen, 30) * 1000));
      expect(SahteEventSource.tum.length).toBe(once + 1);
      beklenen *= 2;
    }
  });

  it("yinelenen_sira_ayiklanir", () => {
    const { result } = renderHook(() => useOlaylar("/api/is/x/olaylar"));
    const es = SahteEventSource.son;
    act(() => {
      es?.olay(olayOrnegi(1));
      es?.olay(olayOrnegi(2));
      es?.olay(olayOrnegi(2));
      es?.olay(olayOrnegi(1));
    });
    expect(result.current.olaylar.map((o) => o.sira)).toEqual([1, 2]);
  });

  it("en_cok_500_olay_tutulur", () => {
    const { result } = renderHook(() => useOlaylar("/api/is/x/olaylar"));
    act(() => {
      for (let i = 1; i <= 520; i++) SahteEventSource.son?.olay(olayOrnegi(i));
    });
    expect(result.current.olaylar).toHaveLength(500);
    expect(result.current.olaylar[0]?.sira).toBe(21);
  });

  it("ucuncu_akis_eskisini_kapatir", () => {
    renderHook(() => useOlaylar("/api/is/a/olaylar"));
    renderHook(() => useOlaylar("/api/is/b/olaylar"));
    renderHook(() => useOlaylar("/api/is/c/olaylar"));
    expect(SahteEventSource.tum).toHaveLength(3);
    expect(SahteEventSource.tum.filter((e) => !e.kapali)).toHaveLength(2);
    expect(SahteEventSource.tum[0]?.kapali).toBe(true);
  });

  it("yol_null_akis_acmaz_ve_kapanirken_kapatir", () => {
    const { rerender, unmount } = renderHook(({ y }: { y: string | null }) => useOlaylar(y), { initialProps: { y: null as string | null } });
    expect(SahteEventSource.tum).toHaveLength(0);
    rerender({ y: "/api/is/x/olaylar" });
    expect(SahteEventSource.tum).toHaveLength(1);
    unmount();
    expect(SahteEventSource.son?.kapali).toBe(true);
  });

  it("sahte_akis_kapaninca_olay_vermez", () => {
    const { result } = renderHook(() => useOlaylar("/api/is/x/olaylar"));
    const es = SahteEventSource.son;
    expect(es?.readyState).toBe(0);
    act(() => es?.ac());
    expect(es?.readyState).toBe(1);
    act(() => es?.close());
    expect(es?.readyState).toBe(2);
    act(() => es?.olay(olayOrnegi(1)));
    expect(result.current.olaylar).toHaveLength(0);
    const f = (): void => {};
    es?.addEventListener("olay", f);
    es?.removeEventListener("olay", f);
  });
});
