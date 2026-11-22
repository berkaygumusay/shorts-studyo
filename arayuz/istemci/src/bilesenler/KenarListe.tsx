import { useUygulama } from "../durum";
import { isEtiketi, kesifEtiketi } from "../metinler";
import { rotaYaz } from "../yonlendirme";
import type { Rota } from "../yonlendirme";

function noktaSinifi(durum: string): string {
  if (durum === "hata") return "nokta hata";
  if (durum === "durduruldu" || durum === "yarida") return "nokta uyari";
  return "nokta";
}

export function KenarListe({ rota }: { rota: Rota }) {
  const { durum } = useUygulama();
  // Sunucu zaten yeniden eskiye sıralar; istemci sırayı varsaymaz.
  const kesifler = [...(durum?.kesifler ?? [])].sort((a, b) => b.olusturma.localeCompare(a.olusturma));
  const isler = [...(durum?.isler ?? [])].sort((a, b) => b.guncelleme.localeCompare(a.guncelleme));
  return (
    <nav className="kenar-liste" aria-label="Kayıtlar">
      <a className="yeni-kesif" href={rotaYaz({ tur: "yeni" })} aria-current={rota.tur === "yeni" ? "page" : undefined}>
        ＋ Yeni keşif
      </a>
      <h2>Sürenler</h2>
      <ul>
        {kesifler.map((k) => (
          <li key={`k-${k.kimlik}`}>
            <a
              href={rotaYaz({ tur: "kesif", kimlik: k.kimlik })}
              className={rota.tur === "kesif" && rota.kimlik === k.kimlik ? "secili" : undefined}
              aria-current={rota.tur === "kesif" && rota.kimlik === k.kimlik ? "page" : undefined}
            >
              <span className={noktaSinifi(k.durum)} />
              <span className="oge-ad">{k.oyun?.kisa_ad ?? k.girdi}</span>
              <span className="oge-etiket">{kesifEtiketi(k)}</span>
            </a>
          </li>
        ))}
        {isler.map((i) => (
          <li key={`i-${i.ad}`}>
            <a
              href={rotaYaz({ tur: "is", ad: i.ad })}
              className={rota.tur === "is" && rota.ad === i.ad ? "secili" : undefined}
              aria-current={rota.tur === "is" && rota.ad === i.ad ? "page" : undefined}
            >
              <span className={noktaSinifi(i.durum)} />
              <span className="oge-ad">{i.baslik}</span>
              <span className="oge-etiket">{isEtiketi(i)}</span>
            </a>
          </li>
        ))}
      </ul>
      <div className="soluk" aria-disabled="true">
        <span>Galeri</span>
      </div>
      <div className="soluk" aria-disabled="true">
        <span>Todolar · Plan 3</span>
      </div>
    </nav>
  );
}
