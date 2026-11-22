import { useUygulama } from "../durum";
import { DISK_ESIGI_GB } from "../metinler";

export function UstSerit({ ulasilamiyor, hata }: { ulasilamiyor: boolean; hata: string | null }) {
  const { durum, diskAz } = useUygulama();
  return (
    <header className="ust-serit">
      <h1>Shorts Stüdyo</h1>
      {durum?.ajan === "sahte" && <span className="rozet">sahte ajan</span>}
      {diskAz && durum !== null && (
        <span className="uyari-serit">
          {`Disk az: ${durum.disk_bos_gb} GB boş (eşik ${DISK_ESIGI_GB} GB); "Ara" ve "Bu konuyla devam" kapalı`}
        </span>
      )}
      {ulasilamiyor && <span className="hata-serit">sunucuya ulaşılamıyor</span>}
      {hata !== null && <span className="hata-serit">{hata}</span>}
    </header>
  );
}
