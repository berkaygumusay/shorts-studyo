import { ekranSec } from "../ekran-sec";
import { useIs, useKesif } from "../kayitlar";
import type { Rota } from "../yonlendirme";
import { HataKutusu } from "./HataKutusu";

/** Görev 9–12 kendi ekranlarını buraya bağlar; şimdilik yer tutucu. */
export function KayitEkrani({ rota }: { rota: Rota }) {
  const kesif = useKesif(rota.tur === "kesif" ? rota.kimlik : null);
  const is = useIs(rota.tur === "is" ? rota.ad : null);
  const hata = rota.tur === "kesif" ? kesif.hata : rota.tur === "is" ? is.hata : null;
  const ad = ekranSec(rota, kesif.veri, is.veri);
  const hazir = rota.tur === "yeni" || (rota.tur === "kesif" ? kesif.veri !== null : is.veri !== null);
  return (
    <>
      {hata !== null && <HataKutusu ileti={hata} />}
      {hazir && <p>yakında: {ad}</p>}
    </>
  );
}
