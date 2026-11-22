import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { apiGet } from "./api";
import { DISK_ESIGI_GB } from "./metinler";
import type { DurumYaniti } from "./tipler";

export function useDurum(aralikMs = 3000): { durum: DurumYaniti | null; ulasilamiyor: boolean; hata: string | null; yenile: () => void } {
  const [durum, setDurum] = useState<DurumYaniti | null>(null);
  const [ulasilamiyor, setUlasilamiyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const canli = useRef(true);
  const sayac = useRef(0);

  const yenile = useCallback(() => {
    const no = ++sayac.current;
    void apiGet<DurumYaniti>("/api/durum").then((s) => {
      if (!canli.current || no !== sayac.current) return;
      if (s.tamam) {
        setDurum(s.veri);
        setUlasilamiyor(false);
        setHata(null);
      } else if (s.durum === 0) {
        setUlasilamiyor(true);
      } else {
        setUlasilamiyor(false);
        setHata(s.hata);
      }
    });
  }, []);

  useEffect(() => {
    canli.current = true;
    yenile();
    const z = setInterval(yenile, aralikMs);
    return () => {
      canli.current = false;
      clearInterval(z);
    };
  }, [yenile, aralikMs]);

  return { durum, ulasilamiyor, hata, yenile };
}

export type UygulamaBaglami = { durum: DurumYaniti | null; kilitli: boolean; diskAz: boolean; yenile: () => void };

const Baglam = createContext<UygulamaBaglami>({ durum: null, kilitli: false, diskAz: false, yenile: () => {} });

export function UygulamaSaglayici(p: { durum: DurumYaniti | null; yenile: () => void; children?: ReactNode }) {
  const { durum, yenile } = p;
  const deger = useMemo<UygulamaBaglami>(
    () => ({ durum, kilitli: durum?.kilitli === true, diskAz: durum !== null && durum.disk_bos_gb < DISK_ESIGI_GB, yenile }),
    [durum, yenile],
  );
  return createElement(Baglam.Provider, { value: deger }, p.children);
}

export function useUygulama(): UygulamaBaglami {
  return useContext(Baglam);
}
