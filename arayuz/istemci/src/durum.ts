import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { apiGet } from "./api";
import { DISK_ESIGI_GB } from "./metinler";
import type { DurumYaniti } from "./tipler";

const DURUM_ZAMAN_ASIMI_MS = 10_000;

export function useDurum(aralikMs = 3000): { durum: DurumYaniti | null; ulasilamiyor: boolean; hata: string | null; yenile: () => void } {
  const [durum, setDurum] = useState<DurumYaniti | null>(null);
  const [ulasilamiyor, setUlasilamiyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const canli = useRef(true);
  const sirada = useRef(false);
  const tekrar = useRef(false);

  // Aynı anda tek istek: yavaş sunucuda istekler yığılmaz. Elle yenileme sürerken gelirse bitince bir kez daha okunur.
  const oku = useCallback((elle: boolean): void => {
    if (sirada.current) {
      if (elle) tekrar.current = true;
      return;
    }
    sirada.current = true;
    const kes = new AbortController();
    const zamanasimi = setTimeout(() => kes.abort(), DURUM_ZAMAN_ASIMI_MS);
    void apiGet<DurumYaniti>("/api/durum", kes.signal).then((s) => {
      clearTimeout(zamanasimi);
      sirada.current = false;
      if (canli.current) {
        if (s.tamam) {
          setDurum(s.veri);
          setUlasilamiyor(false);
          setHata(null);
        } else if (s.durum === 0) {
          setUlasilamiyor(true);
          setHata(null);
        } else {
          setUlasilamiyor(false);
          setHata(s.hata);
        }
      }
      if (tekrar.current && canli.current) {
        tekrar.current = false;
        oku(false);
      }
    });
  }, []);
  const yenile = useCallback(() => oku(true), [oku]);

  useEffect(() => {
    canli.current = true;
    oku(false);
    const z = setInterval(() => oku(false), aralikMs);
    return () => {
      canli.current = false;
      clearInterval(z);
    };
  }, [oku, aralikMs]);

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
