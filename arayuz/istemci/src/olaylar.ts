import { useEffect, useRef, useState } from "react";
import type { Olay } from "./tipler";

const AZAMI_OLAY = 500;
export const AZAMI_AKIS = 2;
const AZAMI_GERI_CEKILME_SN = 30;

type Acik = { es: EventSource; birak: () => void };
const acikAkislar: Acik[] = [];

export function useOlaylar(yol: string | null, gorulen?: (o: Olay) => void): { olaylar: Olay[]; bagli: boolean } {
  const [olaylar, setOlaylar] = useState<Olay[]>([]);
  const [bagli, setBagli] = useState(false);
  const gorulenRef = useRef(gorulen);
  gorulenRef.current = gorulen;

  useEffect(() => {
    setOlaylar([]);
    setBagli(false);
    if (yol === null) return;
    let bitti = false;
    let tutulan: Olay[] = [];
    let son = 0;
    let geri = 1;
    let zamanlayici: ReturnType<typeof setTimeout> | undefined;
    let akis: Acik | undefined;

    const kapat = (): void => {
      if (akis === undefined) return;
      akis.es.close();
      const i = acikAkislar.indexOf(akis);
      if (i >= 0) acikAkislar.splice(i, 1);
      akis = undefined;
    };

    const baglan = (): void => {
      if (bitti) return;
      const es = new EventSource(son > 0 ? `${yol}?sonra=${son}` : yol);
      const bu: Acik = {
        es,
        // Sınır aşıldığında en eski akış kapanır ve yeniden bağlanmaz.
        birak: () => {
          kapat();
          setBagli(false);
        },
      };
      akis = bu;
      acikAkislar.push(bu);
      while (acikAkislar.length > AZAMI_AKIS) acikAkislar[0]?.birak();
      es.onopen = () => {
        geri = 1;
        setBagli(true);
      };
      es.addEventListener("olay", (e) => {
        let o: Olay;
        try {
          o = JSON.parse((e as MessageEvent<string>).data) as Olay;
        } catch {
          return;
        }
        if (typeof o.sira !== "number" || tutulan.some((x) => x.sira === o.sira)) return;
        tutulan = [...tutulan, o].slice(-AZAMI_OLAY);
        if (o.sira > son) son = o.sira;
        setOlaylar(tutulan);
        gorulenRef.current?.(o);
      });
      es.onerror = () => {
        if (akis !== bu) return;
        kapat();
        setBagli(false);
        zamanlayici = setTimeout(baglan, geri * 1000);
        geri = Math.min(geri * 2, AZAMI_GERI_CEKILME_SN);
      };
    };

    baglan();
    return () => {
      bitti = true;
      clearTimeout(zamanlayici);
      kapat();
    };
  }, [yol]);

  return { olaylar, bagli };
}
