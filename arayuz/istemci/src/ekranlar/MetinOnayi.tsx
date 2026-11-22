import { useEffect, useRef, useState } from "react";
import { HataKutusu } from "../bilesenler/HataKutusu";
import { useUygulama } from "../durum";
import { useGonder } from "../gonder";
import { ilkCumle, ilkCumleyiDegistir, kelimeSayisi, tahminiSaniye, vurgula } from "../metin-araclari";
import { duzenlemeAl, duzenlemeSil, duzenlemeYaz } from "../taslak-deposu";
import type { IsYaniti, Olay } from "../tipler";
import { useTurAdi } from "../turler";

type Props = { ad: string; is: IsYaniti; olaylar?: Olay[]; yenile?: () => void };

const dakika = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function MetinOnayi({ ad, is, yenile }: Props) {
  const { kilitli, yenile: durumuYenile } = useUygulama();
  const { kayit, taslak } = is;
  const turAdi = useTurAdi(kayit.tur);
  const sha = taslak?.sha ?? "";
  // Düzenleme hangi taslağa göre yapılıyor: sunucudaki taslak değişirse (çakışma) bununla karşılaştırılır.
  // Kayıtlı düzenleme başka bir sha'ya aitse temel o olur: çakışma paneli açılır, düzenleme kaybolmaz.
  const [kayitli] = useState(() => duzenlemeAl(ad));
  const [temel, setTemel] = useState(kayitli?.sha ?? sha);
  const [metin, setMetin] = useState(kayitli?.metin ?? taslak?.cikti.metin ?? "");
  // Mevcut metin_uyarilari hangi metin için üretildi: yalnız başarıyla (202) gönderilen son metin; yoksa bilinmiyor.
  const [uyariMetni, setUyariMetni] = useState<string | null>(kayitli?.gonderilen ?? null);
  const gonderilirken = useRef<{ metin: string; temel: string } | null>(null);
  const [not, setNot] = useState("");
  const [kutu, setKutu] = useState<"bil" | "uyari" | null>(null);

  const anahtar = `${ad}|${kayit.durum}|${kayit.guncelleme}|${sha}`;
  const basari = (): void => {
    durumuYenile();
    yenile?.();
  };
  const onay = useGonder(anahtar, () => {
    const g = gonderilirken.current;
    if (g !== null) {
      duzenlemeYaz(ad, g.temel, g.metin, g.metin);
      setUyariMetni(g.metin);
    }
    basari();
  });
  const duzelt = useGonder(anahtar, () => {
    duzenlemeSil(ad);
    basari();
  });
  const bekliyor = onay.bekliyor || duzelt.bekliyor;
  const kapali = kilitli || bekliyor;

  // 409: sunucudaki iş değişmiş olabilir; yeniden oku.
  useEffect(() => {
    if (onay.hataDurumu === 409 || duzelt.hataDurumu === 409) yenile?.();
  }, [onay.hataDurumu, duzelt.hataDurumu, onay.hata, duzelt.hata]);

  // Yenileme sonrası açık onay kutusu eski verilere göre kalmasın.
  useEffect(() => setKutu(null), [sha, kayit.guncelleme]);

  if (taslak === null) return <HataKutusu ileti="Taslak okunamadı; işi yeniden oku." />;
  const cikti = taslak.cikti;
  const uyarilar = kayit.metin_uyarilari;
  const bilinmiyorSayisi = cikti.iddialar.filter((i) => i.durum === "bilinmiyor").length;
  const cakisma = taslak.sha !== temel;
  // Uyarı kabulü yalnız uyarıların üretildiği metin için geçerli; düzenlenmişse sunucu yeniden denetlesin.
  const uyariKabulGecerli = uyarilar.length > 0 && metin === uyariMetni;
  const mevcutIlk = ilkCumle(metin);

  const yaz = (v: string): void => {
    if (bekliyor) return;
    setMetin(v);
    setKutu(null);
    duzenlemeYaz(ad, temel, v);
  };
  const ilerle = (bil: boolean, uy: boolean): void => {
    if (bilinmiyorSayisi > 0 && !bil) {
      setKutu("bil");
      return;
    }
    if (uyariKabulGecerli && !uy) {
      setKutu("uyari");
      return;
    }
    setKutu(null);
    gonderilirken.current = { metin, temel };
    onay.gonder(`/api/is/${encodeURIComponent(ad)}/metin-onayla`, {
      metin,
      taslak_sha: temel,
      ...(uyariKabulGecerli ? { uyarilari_kabul: true } : {}),
    });
  };
  const yeniTaslak = (): void => {
    setTemel(taslak.sha);
    setMetin(cikti.metin);
    setUyariMetni(null);
    duzenlemeYaz(ad, taslak.sha, cikti.metin);
  };
  const yenidenYaz = (): void => duzelt.gonder(`/api/is/${encodeURIComponent(ad)}/metin-duzelt`, { not: not.trim() });
  const hata = onay.hata ?? duzelt.hata;

  return (
    <div className="metin-ekrani">
      <div className="metin-ust">
        <h2>
          {kayit.baslik} · {kayit.oyun.kisa_ad} · {turAdi}
        </h2>
        <span className="soluk-metin">
          {tahminiSaniye(metin)} sn tahmini · {kelimeSayisi(metin)} kelime
        </span>
      </div>
      {kayit.geri_donus_nedeni !== null && <p className="uyari-serit">Üretim metni geri gönderdi: {kayit.geri_donus_nedeni}</p>}
      {cikti.goruntu_yetersiz !== null && <p className="uyari-serit">Görüntü yetersiz: {cikti.goruntu_yetersiz.neden}</p>}
      <div className="metin-izgara">
        <div className="metin-sol">
          {cakisma ? (
            <div className="metin-cakisma">
              <p className="uyari-serit">metin bu arada değişti</p>
              <div className="metin-yanyana">
                <label>
                  Senin düzenlemen
                  <textarea className="metin-kutusu" aria-label="Senin düzenlemen" readOnly={bekliyor} value={metin} onChange={(e) => yaz(e.target.value)} />
                </label>
                <label>
                  Yeni taslak
                  <textarea className="metin-kutusu" aria-label="Yeni taslak" readOnly value={cikti.metin} />
                </label>
              </div>
              <button type="button" className="dugme-ikinci" onClick={yeniTaslak}>
                Yeni taslağı al
              </button>
            </div>
          ) : (
            <textarea className="metin-kutusu kutu" aria-label="Metin" readOnly={bekliyor} value={metin} onChange={(e) => yaz(e.target.value)} />
          )}
          <p className="metin-onizleme kutu">
            {vurgula(
              metin,
              uyarilar.map((u) => u.cumle),
            ).map((p, i) => (p.uyari ? <mark key={i}>{p.metin}</mark> : <span key={i}>{p.metin}</span>))}
          </p>
          {uyarilar.length > 0 && (
            <ul className="uyari-listesi">
              {uyarilar.map((u, i) => (
                <li key={i}>
                  <span>{u.cumle}</span> — <span className="uyari-serit">{u.neden}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="metin-sag kutu">
          <b>İddia → kanıt</b>
          {cikti.iddialar.map((d, i) => (
            <div className="iddia" key={i}>
              <span>{d.iddia}</span>
              <br />
              {d.durum === "bilinmiyor" ? (
                <span className="rozet rozet-bil">bilinmiyor</span>
              ) : (
                <span className="rozet rozet-ok">
                  {d.kaynak ?? "kaynak yok"}
                  {d.zaman !== null ? ` · ${dakika(d.zaman)}` : ""}
                </span>
              )}
            </div>
          ))}
          <b>Kanca seçenekleri</b>
          <ul className="kanca-listesi">
            {cikti.kanca_varyantlari.map((v, i) => (
              <li key={i}>
                <span>{v}</span>
                {v.trim() === mevcutIlk && <span className="kanca-isaret"> ✓</span>}{" "}
                <button type="button" className="dugme-ikinci" disabled={bekliyor} onClick={() => yaz(ilkCumleyiDegistir(metin, v))}>
                  Bunu kullan
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="metin-alt">
        <textarea className="metin-not kutu" aria-label="Düzeltme notu" placeholder="Düzeltme notu" maxLength={500} value={not} onChange={(e) => setNot(e.target.value)} />
        <button type="button" className="dugme-ikinci" disabled={kapali || not.trim() === ""} onClick={yenidenYaz}>
          Yeniden yaz
        </button>
        <button type="button" className="dugme-ana" disabled={kapali || cakisma} onClick={() => ilerle(false, false)}>
          Onayla ve üret
        </button>
      </div>
      {kutu === "bil" && (
        <div className="onay-kutusu kutu" role="group" aria-label="Onay">
          <p>{bilinmiyorSayisi} iddia kanıtsız ('bilinmiyor'). Yine de onayla?</p>
          <button type="button" className="dugme-ana" disabled={kapali || cakisma} onClick={() => ilerle(true, false)}>
            Evet, onayla
          </button>{" "}
          <button type="button" className="dugme-ikinci" onClick={() => setKutu(null)}>
            Vazgeç
          </button>
        </div>
      )}
      {kutu === "uyari" && (
        <div className="onay-kutusu kutu" role="group" aria-label="Uyarı onayı">
          <p>Denetim {uyarilar.length} cümleyi dayanaksız buldu.</p>
          <button type="button" className="dugme-ana" disabled={kapali || cakisma} onClick={() => ilerle(true, true)}>
            Uyarılara rağmen onayla
          </button>{" "}
          <button type="button" className="dugme-ikinci" onClick={() => setKutu(null)}>
            Vazgeç
          </button>
        </div>
      )}
      {hata !== null && <HataKutusu ileti={hata} />}
    </div>
  );
}
