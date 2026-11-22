import { useState } from "react";
import type { IsYaniti, Olay } from "../tipler";
import { useTurAdi } from "../turler";

type Props = { ad: string; is: IsYaniti; olaylar?: Olay[]; yenile?: () => void };

export function Bitti({ ad, is }: Props) {
  const { kayit, ekran_yazilari: yazilar, yayin } = is;
  const turAdi = useTurAdi(kayit.tur);
  const [pano, setPano] = useState<{ tamam: boolean; ileti: string } | null>(null);
  const yol = `/api/is/${encodeURIComponent(ad)}/medya`;

  const kopyala = (): void => {
    const yaz = typeof navigator === "undefined" ? undefined : navigator.clipboard?.writeText;
    if (kayit.paket === null || yaz === undefined) {
      setPano({ tamam: false, ileti: "Kopyalanamadı: pano kullanılamıyor; yolu elle seçip kopyala" });
      return;
    }
    const sonuc = (() => {
      try {
        return Promise.resolve(navigator.clipboard.writeText(kayit.paket!));
      } catch (h) {
        return Promise.reject(h);
      }
    })();
    sonuc.then(
      () => setPano({ tamam: true, ileti: "Kopyalandı" }),
      () => setPano({ tamam: false, ileti: "Kopyalanamadı: pano izni verilmedi; yolu elle seçip kopyala" }),
    );
  };

  return (
    <div className="bitti-ekrani">
      <h2>
        {kayit.baslik} · {kayit.oyun.kisa_ad} · {turAdi}
      </h2>
      <div className="bitti-izgara">
        <video className="bitti-video" controls src={`${yol}/video`} />
        <div className="bitti-yan">
          <img className="kare-sayfasi" alt="Kanca karesi" src={`${yol}/kanca`} />
          <img className="kare-sayfasi" alt="Kare sayfası" src={`${yol}/kareler`} />
        </div>
      </div>
      <div className="kutu yayin-kutusu">
        <b>Ajanın yazdığı, onaydan geçmeyen metinler</b>
        {yazilar.length === 0 && yayin === null && <p className="soluk-metin">yayın metni bilinmiyor</p>}
        {yazilar.length > 0 && (
          <>
            <span className="soluk-metin">Ekran yazıları</span>
            <ul>
              {yazilar.map((y, i) => (
                <li key={i}>{y}</li>
              ))}
            </ul>
          </>
        )}
        {yayin !== null && (
          <>
            <span className="soluk-metin">Başlıklar</span>
            <ul>
              {yayin.basliklar.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
            <span className="soluk-metin">Açıklama</span>
            <p className="yayin-metin">{yayin.aciklama}</p>
            <span className="soluk-metin">Sabit yorum</span>
            <p className="yayin-metin">{yayin.sabit_yorum}</p>
          </>
        )}
      </div>
      {kayit.paket !== null && (
        <div className="paket-satiri">
          <span className="soluk-metin">Paket:</span> <code>{kayit.paket}</code>{" "}
          <button type="button" className="dugme-ikinci" onClick={kopyala}>
            Kopyala
          </button>{" "}
          {pano !== null &&
            (pano.tamam ? <span className="kanit-metin">{pano.ileti}</span> : <span className="hata-serit" role="alert">{pano.ileti}</span>)}
        </div>
      )}
    </div>
  );
}
