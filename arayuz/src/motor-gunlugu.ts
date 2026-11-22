// Motor süreç satırlarını iş olay günlüğüne taşır (sınırlı). Zamanlayıcı yok (bilinçli): yazımlar yalnız motor
// satırı geldiğinde, yani sunucunun kendi motor adımı sürerken olur; geç bir yazım başka bir ajan koşusunun
// bütünlük kapısında ihlal sayılırdı. Bir patlamanın son sayımı yalnız o işin sonraki satırıyla yazılır.

type SatirGeriCagrisi = (ad: string | null, akis: "out" | "err", metin: string) => void;

const EN_UZUN = 500;
const PENCERE_SATIRI = 20;

export function motorSatirlari(
  yaz: (ad: string, ileti: string) => void,
  saat: () => number = Date.now,
): SatirGeriCagrisi {
  const durum = new Map<string, { pencere: number; yazilan: number; atlanan: number }>();
  return (ad, _akis, metin) => {
    if (ad === null) return;
    let t = metin.replace(/[\p{Cc}\p{Cf}]/gu, " ").trim();
    if (t === "") return;
    if (t.length > EN_UZUN) t = `${t.slice(0, EN_UZUN - 1)}…`;
    const pencere = Math.floor(saat() / 1000);
    let d = durum.get(ad);
    if (d === undefined) {
      d = { pencere, yazilan: 0, atlanan: 0 };
      durum.set(ad, d);
    }
    const guvenli = (ileti: string): void => {
      try {
        yaz(ad, ileti);
      } catch {
        // Günlük yazımı motoru bozmaz.
      }
    };
    if (pencere !== d.pencere) {
      const atlanan = d.atlanan;
      d.pencere = pencere;
      d.yazilan = 0;
      d.atlanan = 0;
      if (atlanan > 0) guvenli(`… ${atlanan} satır atlandı`);
    }
    if (d.yazilan >= PENCERE_SATIRI) {
      d.atlanan += 1;
      return;
    }
    d.yazilan += 1;
    guvenli(t);
  };
}
