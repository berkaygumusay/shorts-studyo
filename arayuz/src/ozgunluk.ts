import { donmusTabloOku, isJsonOku } from "./cekimler-oku.js";
import type { IsKaydi } from "./tipler.js";
import type { Kokler } from "./yollar.js";

type OzgunlukKaydi = Pick<IsKaydi, "baslik" | "kalip" | "cekimler_sha">;
type Olcum = { ad: string; deger: number | string; birim: string; aciklama: string };
type Benzer = { is: string; baslik: string; ortak: string[] };
type OzgunlukYaniti = { karsilastirilan: number; olcumler: Olcum[]; benzerler: Benzer[] };
const KALIP_ALANLARI = ["acilis", "ritim", "kart"] as const;
const DIGER_IS_AZAMI = 200;
const BENZER_AZAMI = 10;

const nesne = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const kullanilabilirKimlik = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const doluDizi = (v: unknown): boolean => Array.isArray(v) && v.length > 0;

function isOzellikleri(k: Kokler, ad: string, kayit: OzgunlukKaydi) {
  const tablo = donmusTabloOku(k, ad, kayit);
  if (tablo === null) return null;

  const sureler: number[] = [];
  let toplam = 0;
  let katmanli = 0;
  let kartSayisi = 0;
  for (const c of tablo.cekimler) {
    if (typeof c.bas !== "number" || typeof c.son !== "number") return null;
    const sure = c.son - c.bas;
    if (!Number.isFinite(sure) || sure <= 0) return null;
    sureler.push(sure);
    toplam += sure;
    const kart = nesne(c.kart);
    if (kart) kartSayisi++;
    if (kart || doluDizi(c.katman) || doluDizi(c.isaret) || (typeof c.bulanik === "number" && c.bulanik >= 15)) katmanli += sure;
  }
  if (!Number.isFinite(toplam)) return null;
  const ortalama = sureler.length === 0 ? 0 : toplam / sureler.length;
  const muzik = isJsonOku(tablo.dizin, "ses/muzik.json", 64 * 1024);
  return {
    sureler, ortalama, katmanliPay: toplam > 0 ? katmanli / toplam : 0, kartSayisi,
    kalip: kayit.kalip,
    stil: kullanilabilirKimlik(tablo.ayar.stil_hazir) ? tablo.ayar.stil_hazir : "klasik",
    muzik: nesne(muzik) && muzik.gecici !== true && kullanilabilirKimlik(muzik.kimlik) ? muzik.kimlik : "gecici",
  };
}

function olcumleriOlustur(o: NonNullable<ReturnType<typeof isOzellikleri>>): Olcum[] {
  const n = o.sureler.length;
  const ss = n === 0 ? 0 : Math.sqrt(o.sureler.reduce((toplam, sure) => toplam + (sure - o.ortalama) ** 2, 0) / n);
  const olcumler: Olcum[] = [
    { ad: "cekim_sayisi", deger: n, birim: "adet", aciklama: "Dondurulmuş tablodaki çekim sayısı" },
    { ad: "ortalama_cekim_sn", deger: o.ortalama, birim: "sn", aciklama: "Ortalama çekim süresi" },
    { ad: "cekim_sure_ss", deger: ss, birim: "sn", aciklama: "Çekim sürelerinin standart sapması" },
    { ad: "katmanli_pay", deger: o.katmanliPay, birim: "oran", aciklama: "Katmanlı çekim süresinin toplam çekim süresine oranı" },
    { ad: "kart_sayisi", deger: o.kartSayisi, birim: "adet", aciklama: "Kanıt kartı içeren çekim sayısı" },
  ];
  if (o.kalip != null) {
    const aciklama = { acilis: "Açılış kalıbı", ritim: "Ritim kalıbı", kart: "Kart kalıbı" };
    for (const ad of KALIP_ALANLARI) olcumler.push({ ad, deger: o.kalip[ad], birim: "kimlik", aciklama: aciklama[ad] });
  }
  olcumler.push(
    { ad: "stil_hazir", deger: o.stil, birim: "kimlik", aciklama: "Hazır stil" },
    { ad: "muzik", deger: o.muzik, birim: "kimlik", aciklama: "İşin müzik parçası" },
  );
  return olcumler;
}

export function ozgunlukOlustur(
  k: Kokler,
  ad: string,
  kayit: OzgunlukKaydi,
  digerKayitlar: () => readonly { ad: string; kayit: OzgunlukKaydi }[],
): OzgunlukYaniti {
  const asil = isOzellikleri(k, ad, kayit);
  if (asil === null) return { karsilastirilan: 0, olcumler: [], benzerler: [] };

  let karsilastirilan = 0;
  const benzerler: Benzer[] = [];
  for (const diger of digerKayitlar().filter((d) => d.ad !== ad).slice(0, DIGER_IS_AZAMI)) {
    const o = isOzellikleri(k, diger.ad, diger.kayit);
    if (o === null) continue;
    karsilastirilan++;
    const ortak: string[] = KALIP_ALANLARI.filter((a) => asil.kalip != null && asil.kalip[a] === o.kalip?.[a]);
    if (asil.stil !== "klasik" && asil.stil === o.stil) ortak.push("stil");
    if (asil.muzik !== "gecici" && asil.muzik === o.muzik) ortak.push("muzik");
    if (asil.sureler.length > 0 && o.sureler.length > 0 && Math.abs(asil.ortalama - o.ortalama) + 1e-9 < 0.3) ortak.push("ritim_benzer");
    if (ortak.length >= 2) benzerler.push({ is: diger.ad, baslik: diger.kayit.baslik, ortak });
  }
  benzerler.sort((a, b) => b.ortak.length - a.ortak.length);
  return { karsilastirilan, olcumler: olcumleriOlustur(asil), benzerler: benzerler.slice(0, BENZER_AZAMI) };
}
