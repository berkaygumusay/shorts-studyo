import { useEffect, useRef, useState } from "react";
import { apiPost } from "../api";
import { HataKutusu } from "../bilesenler/HataKutusu";
import { useUygulama } from "../durum";
import type { Kesif, Olay } from "../tipler";
import { rotaYaz } from "../yonlendirme";

const IPTAL_METNI = "iptal edildi";

type Props = { kesif?: Kesif; olaylar?: Olay[]; yenile?: () => void; onekOyun?: string };

/**
 * Tek istek kuralı: bir tıklama yığını en çok bir POST üretir. Hata olursa kapı açılır; başarıda ise
 * kayıt (`anahtar`) değişene dek kapalı kalır, böylece henüz eski durumdayken ikinci POST gitmez.
 */
function useGonder(anahtar: string, basari: (veri: unknown) => void) {
  const ucta = useRef(false);
  const [bekliyor, setBekliyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  useEffect(() => {
    ucta.current = false;
    setBekliyor(false);
  }, [anahtar]);
  const gonder = (yol: string, govde?: unknown): void => {
    if (ucta.current) return;
    ucta.current = true;
    setBekliyor(true);
    setHata(null);
    void apiPost<unknown>(yol, govde).then((s) => {
      if (s.tamam) {
        basari(s.veri);
      } else {
        ucta.current = false;
        setBekliyor(false);
        setHata(s.hata);
      }
    });
  };
  return { gonder, bekliyor, hata };
}

export function YeniKesif({ kesif, olaylar = [], yenile, onekOyun }: Props) {
  const { durum, kilitli, diskAz, yenile: durumuYenile } = useUygulama();
  const [metin, setMetin] = useState(onekOyun ?? "");
  const { gonder, bekliyor, hata } = useGonder(kesif === undefined ? "" : `${kesif.kimlik}|${kesif.durum}|${kesif.secilen_tur ?? ""}|${kesif.oyun?.ad ?? ""}`, (veri) => {
    durumuYenile();
    yenile?.();
    const kimlik = (veri as { kimlik?: unknown } | null)?.kimlik;
    if (kesif === undefined && typeof kimlik === "string") window.location.hash = rotaYaz({ tur: "kesif", kimlik });
  });
  const kapali = kilitli || bekliyor;
  const yol = kesif === undefined ? "" : `/api/kesif/${encodeURIComponent(kesif.kimlik)}`;

  const sekmeler = (
    <div className="sekmeler">
      <span className="sekme secili">Oyun</span>
      <span className="sekme soluk-sekme" aria-disabled="true">
        🔒 Film
      </span>
      <span className="sekme soluk-sekme" aria-disabled="true">
        🔒 Dizi
      </span>
    </div>
  );
  const hataKutusu = hata !== null && <HataKutusu ileti={hata} />;

  if (kesif === undefined) {
    const bos = metin.trim() === "";
    return (
      <div className="yeni-kesif">
        {sekmeler}
        <form
          className="kutu ara-satiri"
          onSubmit={(e) => {
            e.preventDefault();
            if (!bos && !diskAz && !kapali) gonder("/api/kesif", { oyun_adi: metin.trim() });
          }}
        >
          <input value={metin} onChange={(e) => setMetin(e.target.value)} placeholder="Oyun adı" aria-label="Oyun adı" maxLength={200} />
          <button type="submit" className="dugme-ana" disabled={bos || diskAz || kapali}>
            Ara
          </button>
        </form>
        {diskAz && <p className="uyari-serit">Disk alanı az: yeni keşif başlatılamaz.</p>}
        {hataKutusu}
      </div>
    );
  }

  const iptal = (
    <button type="button" className="dugme-ikinci" disabled={kapali} onClick={() => gonder(`${yol}/iptal`)}>
      İptal
    </button>
  );
  const sirada = durum?.sira.bekleyenler.includes(`kesif:${kesif.kimlik}`) === true;
  const tanindi =
    kesif.oyun !== null ? (
      <p className="tanindi">
        <span>✓ Tanındı:</span> <b>{kesif.oyun.ad}</b> ({kesif.oyun.kisa_ad}) · {kesif.oyun.yayinci}
      </p>
    ) : null;

  let govde;
  switch (kesif.durum) {
    case "calisiyor":
      govde = (
        <div className="kutu">
          {sirada ? (
            <p>sırada — üretim bitince başlar</p>
          ) : (
            <p>
              <span className="donen" role="status" aria-label="çalışıyor" /> Oyun aranıyor…
            </p>
          )}
          {iptal}
        </div>
      );
      break;
    case "oyun_bekliyor":
      govde = (
        <>
          <h2>Hangisini kastettin?</h2>
          <div className="izgara">
            {kesif.belirsiz.map((b) => (
              <button type="button" key={b.ad} className="kutu kart" disabled={kapali} onClick={() => gonder(`${yol}/oyun`, { ad: b.ad })}>
                <b>{b.ad}</b>
                <span className="soluk-metin">{b.aciklama}</span>
              </button>
            ))}
          </div>
        </>
      );
      break;
    case "tur_bekliyor":
      govde = (
        <>
          {tanindi}
          <div className="izgara">
            {kesif.turler.map((t) =>
              t.kilitli ? (
                <button type="button" key={t.anahtar} className="kutu kart kart-kilitli" disabled>
                  <b>{t.ad}</b> 🔒
                  <span className="soluk-metin">yakında</span>
                </button>
              ) : (
                <button type="button" key={t.anahtar} className="kutu kart" disabled={kapali} onClick={() => gonder(`${yol}/tur`, { anahtar: t.anahtar })}>
                  <b>{t.ad}</b>
                  <span className="soluk-metin">{t.aciklama}</span>
                </button>
              ),
            )}
          </div>
        </>
      );
      break;
    case "taraniyor": {
      const tur = kesif.turler.find((t) => t.anahtar === kesif.secilen_tur)?.ad ?? kesif.secilen_tur ?? "";
      govde = (
        <>
          {tanindi}
          <div className="kutu">
            <p>
              <span className="donen" role="status" aria-label="taranıyor" /> {tur} · konular aranıyor…
            </p>
            <ul className="olay-satirlari">
              {olaylar.map((o) => (
                <li key={o.sira}>{o.ileti}</li>
              ))}
            </ul>
            {iptal}
          </div>
        </>
      );
      break;
    }
    case "hata":
      govde =
        kesif.hata?.includes(IPTAL_METNI) === true ? (
          <div className="iptal-kutusu">
            <p>iptal edildi</p>
            <YeniKesifDugmesi />
          </div>
        ) : (
          <>
            <HataKutusu ileti={kesif.hata ?? "bilinmeyen hata"} />
            <YeniKesifDugmesi />
          </>
        );
      break;
    default:
      govde = null;
  }

  return (
    <div className="yeni-kesif">
      {sekmeler}
      {govde}
      {hataKutusu}
    </div>
  );
}

function YeniKesifDugmesi() {
  return (
    <button type="button" className="dugme-ikinci" onClick={() => void (window.location.hash = rotaYaz({ tur: "yeni" }))}>
      Yeni keşif
    </button>
  );
}
