import { useState } from "react";
import { HataKutusu } from "../bilesenler/HataKutusu";
import { useUygulama } from "../durum";
import { useGonder } from "../gonder";
import { ADIM_ADLARI } from "../metinler";
import type { IsYaniti, Olay } from "../tipler";
import { useTurAdi } from "../turler";
import { durdurulabilir, gorunenAdimlar, uretimSeridi } from "../uretim-durumu";

type Props = { ad: string; is: IsYaniti; olaylar: Olay[]; yenile?: () => void };

const saat = (iso: string): string => {
  const t = new Date(iso);
  return Number.isNaN(t.getTime()) ? iso : t.toLocaleTimeString("tr-TR");
};

export function Uretim({ ad, is, olaylar, yenile }: Props) {
  const { kilitli, yenile: durumuYenile } = useUygulama();
  const { kayit } = is;
  const turAdi = useTurAdi(kayit.tur);
  const [rapor, setRapor] = useState(false);
  const anahtar = `${ad}|${kayit.durum}|${kayit.guncelleme}`;
  const basari = (): void => {
    durumuYenile();
    yenile?.();
  };
  const durdur = useGonder(anahtar, basari);
  const surdur = useGonder(anahtar, basari);
  const kapali = kilitli || durdur.bekliyor || surdur.bekliyor;
  const yol = `/api/is/${encodeURIComponent(ad)}`;
  const serit = uretimSeridi(kayit);
  const sonOlay = olaylar[olaylar.length - 1];
  const hata = durdur.hata ?? surdur.hata;
  const hataAdimi = kayit.hata?.adim ?? null;

  return (
    <div className="uretim-ekrani">
      <div className="uretim-ust">
        <h2>
          {kayit.baslik} · {kayit.oyun.kisa_ad} · {turAdi}
        </h2>
        {durdurulabilir(kayit) && (
          <button type="button" className="dugme-ikinci" disabled={kapali} onClick={() => durdur.gonder(`${yol}/durdur`)}>
            ⏸ Durdur
          </button>
        )}
      </div>
      <div className="uretim-izgara">
        <ul className="kutu adim-listesi" aria-label="Adımlar">
          {gorunenAdimlar(kayit).map((a) => {
            const d = kayit.adimlar[a];
            const hatali = d === "hata" || hataAdimi === a;
            const ileti = hatali && kayit.hata !== null ? kayit.hata.ileti : null;
            const isaret = hatali ? "✕" : d === "bitti" ? "✓" : d === "suruyor" ? "●" : "○";
            return (
              <li key={a} className={hatali ? "adim adim-hata" : d === "bitti" ? "adim adim-bitti" : d === "suruyor" ? "adim adim-suruyor" : "adim soluk-metin"}>
                {isaret} <span>{ADIM_ADLARI[a]}</span>
                {ileti !== null && <span className="adim-ileti"> {ileti}</span>}
              </li>
            );
          })}
        </ul>
        <div className="uretim-sag">
          {kayit.durum === "calisiyor" && sonOlay !== undefined && (
            <div className="kutu">
              <span className="soluk-metin">Şu an:</span> {sonOlay.ileti}
            </div>
          )}
          <div className="kutu gunluk" role="log" aria-label="Günlük">
            {olaylar.map((o) => (
              <div key={o.sira}>
                {saat(o.zaman)} {o.ileti}
              </div>
            ))}
          </div>
          {serit !== null && (
            <div className={`kutu serit serit-${serit.renk}`} role="status">
              <span>{serit.metin}</span>{" "}
              {serit.rapor && (
                <button type="button" className="dugme-ikinci" onClick={() => setRapor((r) => !r)}>
                  Raporu aç
                </button>
              )}{" "}
              {serit.eylem === "surdur" && (
                <button type="button" className="dugme-ana" disabled={kapali} onClick={() => surdur.gonder(`${yol}/surdur`)}>
                  Sürdür
                </button>
              )}
              {serit.eylem === "yeni_kesif" && (
                <a className="dugme-ana" href="#/yeni">
                  Yeni keşif
                </a>
              )}
            </div>
          )}
          {serit?.rapor === true && rapor && (
            <div className="kutu">
              <pre className="rapor">{is.kontrol_raporu ?? "rapor bilinmiyor"}</pre>
              <img className="kare-sayfasi" alt="Kare sayfası" src={`${yol}/medya/kareler`} />
            </div>
          )}
          {hata !== null && <HataKutusu ileti={hata} />}
        </div>
      </div>
    </div>
  );
}
