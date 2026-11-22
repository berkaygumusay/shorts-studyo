import { KayitEkrani } from "./bilesenler/KayitEkrani";
import { KenarListe } from "./bilesenler/KenarListe";
import { KilitPerdesi } from "./bilesenler/KilitPerdesi";
import { UstSerit } from "./bilesenler/UstSerit";
import { UygulamaSaglayici, useDurum } from "./durum";
import { useRota } from "./yonlendirme";

export function Uygulama() {
  const [rota] = useRota();
  const { durum, ulasilamiyor, hata, yenile } = useDurum();
  return (
    <UygulamaSaglayici durum={durum} yenile={yenile}>
      <div className="kabuk">
        <UstSerit ulasilamiyor={ulasilamiyor} hata={hata} />
        <KenarListe rota={rota} />
        <main className="icerik">
          <KayitEkrani rota={rota} />
        </main>
        {durum?.kilitli === true && <KilitPerdesi neden={durum.kilit_nedeni} />}
      </div>
    </UygulamaSaglayici>
  );
}
