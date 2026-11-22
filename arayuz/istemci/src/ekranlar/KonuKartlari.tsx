import { useState } from "react";
import { apiGet } from "../api";
import { HataKutusu } from "../bilesenler/HataKutusu";
import { useUygulama } from "../durum";
import { useGonder } from "../gonder";
import { guvenliBaglanti, kucukResim } from "../guvenli";
import type { DurumYaniti, Kesif, Konu, Olay } from "../tipler";
import { rotaYaz } from "../yonlendirme";

type Props = { kesif: Kesif; olaylar?: Olay[]; yenile?: () => void };

const IS_YOK = "iş başlatıldı ama listede görünmedi: kenar listesine bak";

/** 202 sonrası `/api/durum`'da bu keşif+aday için en yeni (`guncelleme`) iş. */
async function isAdiBul(kimlik: string, aday: string): Promise<{ ad: string | null } | { hata: string }> {
  const s = await apiGet<DurumYaniti>("/api/durum");
  if (!s.tamam) return { hata: s.hata };
  const adaylar = s.veri.isler.filter((i) => i.kesif === kimlik && i.aday === aday);
  adaylar.sort((a, b) => Date.parse(b.guncelleme) - Date.parse(a.guncelleme));
  return { ad: adaylar[0]?.ad ?? null };
}

function Metin({ url }: { url: string }) {
  const g = guvenliBaglanti(url);
  return g === null ? <>{url}</> : (
    <a href={g} target="_blank" rel="noopener noreferrer">
      {url}
    </a>
  );
}

function Kart({ konu, acik, ac, kapali, devamEt }: { konu: Konu; acik: boolean; ac: () => void; kapali: boolean; devamEt: () => void }) {
  const resim = konu.videolar.map((v) => kucukResim(v.id)).find((r) => r !== null) ?? null;
  return (
    <article className={`kutu konu-karti${konu.tiklanabilir ? "" : " konu-soluk"}${konu.onerilen ? " konu-onerilen" : ""}`}>
      {resim !== null && <img className="konu-resim" src={resim} alt="" loading="lazy" />}
      <b>{konu.baslik}</b>
      <span className="soluk-metin">{konu.aciklama}</span>
      <div className="rozetler">
        {konu.tiklanabilir ? (
          <button type="button" className="rozet rozet-ok" aria-expanded={acik} onClick={ac}>
            {konu.video_kaynak} kanal
          </button>
        ) : (
          <span className="rozet rozet-kir">{konu.neden_tiklanamaz ?? "seçilemez"}</span>
        )}
        {konu.ek_kaynaklar.length > 0 && <span className="rozet rozet-mavi">+{konu.ek_kaynaklar.length} kaynak</span>}
        {konu.onerilen && <span className="rozet rozet-mavi">önerilen</span>}
        {konu.surprizbozan && <span className="rozet rozet-bil">sürprizbozan</span>}
      </div>
      {acik && (
        <ul className="kaynak-listesi">
          {konu.videolar.map((v) => (
            <li key={v.id + v.url}>
              {guvenliBaglanti(v.url) === null ? (
                <>
                  {v.baslik} · {v.kanal} · {v.url}
                </>
              ) : (
                <>
                  <a href={v.url} target="_blank" rel="noopener noreferrer">
                    {v.baslik}
                  </a>{" "}
                  · {v.kanal}
                </>
              )}
            </li>
          ))}
          {konu.ek_kaynaklar.map((e) => (
            <li key={e}>
              <Metin url={e} />
            </li>
          ))}
        </ul>
      )}
      {konu.tiklanabilir && (
        <div>
          <button type="button" className="dugme-ana" disabled={kapali} onClick={devamEt}>
            Bu konuyla devam
          </button>
        </div>
      )}
    </article>
  );
}

export function KonuKartlari({ kesif, yenile }: Props) {
  const { kilitli, diskAz, yenile: durumuYenile } = useUygulama();
  const [acik, setAcik] = useState<ReadonlySet<string>>(new Set());
  const [kayip, setKayip] = useState<string | null>(null);
  const { gonder, bekliyor, hata } = useGonder(`${kesif.kimlik}|${kesif.durum}`, (veri) => {
    durumuYenile();
    yenile?.();
    const aday = (veri as { aday?: unknown } | null)?.aday;
    if (typeof aday !== "string") {
      setKayip(IS_YOK);
      return;
    }
    void isAdiBul(kesif.kimlik, aday).then((s) => {
      if ("hata" in s) setKayip(s.hata);
      else if (s.ad === null) setKayip(IS_YOK);
      else window.location.hash = rotaYaz({ tur: "is", ad: s.ad });
    });
  });
  const kapali = kilitli || diskAz || bekliyor;
  const tur = kesif.turler.find((t) => t.anahtar === kesif.secilen_tur)?.ad ?? kesif.secilen_tur ?? "";
  const kisa = kesif.oyun?.kisa_ad ?? kesif.girdi;
  const hicYok = !kesif.konular.some((k) => k.tiklanabilir);

  const devamEt = (aday: string): void => {
    setKayip(null);
    gonder(`/api/kesif/${encodeURIComponent(kesif.kimlik)}/konu`, { aday });
  };

  return (
    <div className="konu-ekrani">
      <h2>
        {kisa} · {tur} — bir konu seç
      </h2>
      {hicYok && <p className="uyari-serit">İki kaynaklı konu bulunamadı.</p>}
      {diskAz && <p className="uyari-serit">Disk alanı az: konu onaylanamaz.</p>}
      <div className="izgara konu-izgara">
        {kesif.konular.map((k) => (
          <Kart
            key={k.aday}
            konu={k}
            acik={acik.has(k.aday)}
            ac={() => setAcik((o) => (o.has(k.aday) ? new Set([...o].filter((x) => x !== k.aday)) : new Set([...o, k.aday])))}
            kapali={kapali}
            devamEt={() => devamEt(k.aday)}
          />
        ))}
      </div>
      {hicYok && (
        <button
          type="button"
          className="dugme-ikinci"
          onClick={() => void (window.location.hash = rotaYaz({ tur: "yeni", oyun: kesif.oyun?.ad ?? kesif.girdi }))}
        >
          Aynı oyunla yeni keşif
        </button>
      )}
      {kesif.reddedilen.length > 0 && (
        <details className="reddedilen">
          <summary>Reddedilen ({kesif.reddedilen.length})</summary>
          <ul>
            {kesif.reddedilen.map((r, i) => (
              <li key={i}>
                <b>{r.baslik}</b> — {r.neden}
              </li>
            ))}
          </ul>
        </details>
      )}
      {hata !== null && <HataKutusu ileti={hata} />}
      {kayip !== null && <HataKutusu ileti={kayip} />}
    </div>
  );
}
