import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet } from "./api";
import { useUygulama } from "./durum";
import { useOlaylar } from "./olaylar";
import type { IsYaniti, Kesif, Olay } from "./tipler";

const EN_SIK_OKUMA_MS = 500;

type Kayit<T> = { veri: T | null; hata: string | null; olaylar: Olay[]; yenile: () => void };

/** İlk okuma + SSE olayı / kenar listesi imzası değişince (en çok 500 ms'de bir) yeniden okuma. */
function useKayit<T>(yol: string | null, olayYolu: string | null, imza: string): Kayit<T> {
  const [veri, setVeri] = useState<T | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const { olaylar } = useOlaylar(olayYolu);
  const sonOkuma = useRef(0);
  const zamanlayici = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sayac = useRef(0);
  const onceki = useRef<{ yol: string | null; tetik: string } | null>(null);

  const oku = useCallback((): void => {
    if (yol === null) return;
    const no = ++sayac.current;
    sonOkuma.current = Date.now();
    void apiGet<T>(yol).then((s) => {
      if (no !== sayac.current) return;
      if (s.tamam) {
        setVeri(s.veri);
        setHata(null);
      } else {
        setHata(s.hata);
      }
    });
  }, [yol]);

  useEffect(() => {
    setVeri(null);
    setHata(null);
    oku();
    return () => {
      sayac.current++;
      clearTimeout(zamanlayici.current);
      zamanlayici.current = undefined;
    };
  }, [oku]);

  const tetik = `${olaylar.length}:${olaylar[olaylar.length - 1]?.sira ?? ""}|${imza}`;
  useEffect(() => {
    const once = onceki.current;
    onceki.current = { yol, tetik };
    if (once === null || once.yol !== yol || once.tetik === tetik || zamanlayici.current !== undefined) return;
    const bekle = Math.max(0, EN_SIK_OKUMA_MS - (Date.now() - sonOkuma.current));
    zamanlayici.current = setTimeout(() => {
      zamanlayici.current = undefined;
      oku();
    }, bekle);
  }, [yol, tetik, oku]);

  return { veri, hata, olaylar, yenile: oku };
}

export function useKesif(kimlik: string | null): { veri: Kesif | null; hata: string | null; olaylar: Olay[]; yenile: () => void } {
  const { durum } = useUygulama();
  const k = kimlik === null ? undefined : durum?.kesifler.find((x) => x.kimlik === kimlik);
  const e = kimlik === null ? null : encodeURIComponent(kimlik);
  return useKayit<Kesif>(e === null ? null : `/api/kesif/${e}`, e === null ? null : `/api/kesif/${e}/olaylar`, k === undefined ? "" : k.durum);
}

export function useIs(ad: string | null): { veri: IsYaniti | null; hata: string | null; olaylar: Olay[]; yenile: () => void } {
  const { durum } = useUygulama();
  const i = ad === null ? undefined : durum?.isler.find((x) => x.ad === ad);
  const e = ad === null ? null : encodeURIComponent(ad);
  return useKayit<IsYaniti>(
    e === null ? null : `/api/is/${e}`,
    e === null ? null : `/api/is/${e}/olaylar`,
    i === undefined ? "" : `${i.durum}|${i.asama}|${i.guncelleme}`,
  );
}
