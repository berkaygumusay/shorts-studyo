import { KonuKartlari } from "../ekranlar/KonuKartlari";
import { Bitti } from "../ekranlar/Bitti";
import { MetinOnayi } from "../ekranlar/MetinOnayi";
import { Uretim } from "../ekranlar/Uretim";
import { YeniKesif } from "../ekranlar/YeniKesif";
import { ekranSec } from "../ekran-sec";
import { useIs, useKesif } from "../kayitlar";
import type { Rota } from "../yonlendirme";
import { HataKutusu } from "./HataKutusu";

/** Ekran seçimi `ekranSec`'ten gelir; her ekran kendi bileşenine bağlanır. */
export function KayitEkrani({ rota }: { rota: Rota }) {
  const kesif = useKesif(rota.tur === "kesif" ? rota.kimlik : null);
  const is = useIs(rota.tur === "is" ? rota.ad : null);
  const hata = rota.tur === "kesif" ? kesif.hata : rota.tur === "is" ? is.hata : null;
  const ad = ekranSec(rota, kesif.veri, is.veri);
  const hazir = rota.tur === "yeni" || (rota.tur === "kesif" ? kesif.veri !== null : is.veri !== null);
  return (
    <>
      {hata !== null && <HataKutusu ileti={hata} />}
      {hazir && (ad === "yeni" ? <YeniKesif onekOyun={rota.tur === "yeni" ? rota.oyun : undefined} /> : ad === "kesif" && kesif.veri !== null ? <YeniKesif kesif={kesif.veri} olaylar={kesif.olaylar} yenile={kesif.yenile} /> : ad === "konu" && kesif.veri !== null ? <KonuKartlari kesif={kesif.veri} olaylar={kesif.olaylar} yenile={kesif.yenile} /> : ad === "metin" && rota.tur === "is" && is.veri !== null ? <MetinOnayi ad={rota.ad} is={is.veri} olaylar={is.olaylar} yenile={is.yenile} /> : ad === "uretim" && rota.tur === "is" && is.veri !== null ? <Uretim ad={rota.ad} is={is.veri} olaylar={is.olaylar} yenile={is.yenile} /> : ad === "bitti" && rota.tur === "is" && is.veri !== null ? <Bitti ad={rota.ad} is={is.veri} olaylar={is.olaylar} yenile={is.yenile} /> : <p>yakında: {ad}</p>)}
    </>
  );
}
