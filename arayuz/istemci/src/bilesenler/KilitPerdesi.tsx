import { KILIT_PERDESI_ILETISI } from "../metinler";

export function KilitPerdesi({ neden }: { neden: string | null }) {
  return (
    <div className="kilit-perdesi" role="alertdialog" aria-modal="true" aria-labelledby="kilit-baslik" aria-describedby="kilit-metin">
      <div className="kilit-kutu">
        <h2 id="kilit-baslik">Sunucu kilitli</h2>
        <p id="kilit-metin">
          {neden ?? "korunan dosyalar değişti"}
        </p>
        <p>{KILIT_PERDESI_ILETISI}</p>
      </div>
    </div>
  );
}
