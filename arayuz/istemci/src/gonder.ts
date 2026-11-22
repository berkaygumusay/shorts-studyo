import { useEffect, useRef, useState } from "react";
import { apiPost } from "./api";

/**
 * Tek istek kuralı: bir tıklama yığını en çok bir POST üretir. Hata olursa kapı açılır; başarıda ise
 * kayıt (`anahtar`) değişene dek kapalı kalır, böylece henüz eski durumdayken ikinci POST gitmez.
 */
export function useGonder(anahtar: string, basari: (veri: unknown) => void) {
  const ucta = useRef(false);
  const [bekliyor, setBekliyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [hataDurumu, setHataDurumu] = useState<number | null>(null);
  useEffect(() => {
    ucta.current = false;
    setBekliyor(false);
  }, [anahtar]);
  const gonder = (yol: string, govde?: unknown): void => {
    if (ucta.current) return;
    ucta.current = true;
    setBekliyor(true);
    setHata(null);
    setHataDurumu(null);
    void apiPost<unknown>(yol, govde).then((s) => {
      if (s.tamam) {
        basari(s.veri);
      } else {
        ucta.current = false;
        setBekliyor(false);
        setHata(s.hata);
        setHataDurumu(s.durum);
      }
    });
  };
  return { gonder, bekliyor, hata, hataDurumu };
}
