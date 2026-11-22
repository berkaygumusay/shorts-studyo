import { ADIM_SIRASI } from "./metinler";
import type { Adim, IsKaydi } from "./tipler";

export type Serit = { renk: "kirmizi" | "sari" | "gri"; metin: string; eylem: "surdur" | "yeni_kesif" | null; rapor: boolean };

const HAZIRLIK_ADIMLARI: readonly Adim[] = ["onay", "topla", "metin"];

export function gorunenAdimlar(k: IsKaydi): readonly Adim[] {
  return k.asama === "hazirlik" || k.asama === "metin_onayi" ? HAZIRLIK_ADIMLARI : ADIM_SIRASI;
}

export function durdurulabilir(k: Pick<IsKaydi, "durum">): boolean {
  return k.durum === "sirada" || k.durum === "calisiyor";
}

/** Öncelik güvenlik kuralıdır: kurcalanmış işe asla "Sürdür" sunulmaz. */
export function uretimSeridi(k: IsKaydi): Serit | null {
  if (k.kurcalandi === true) {
    return { renk: "kirmizi", metin: "Ajan bu işin dosyalarına dokundu; konu yeniden seçilmeli", eylem: "yeni_kesif", rapor: false };
  }
  if (k.durum === "goruntu_yetersiz") {
    return { renk: "gri", metin: k.hata?.ileti ?? "Görüntü yetersiz", eylem: "yeni_kesif", rapor: false };
  }
  if (k.tukendi === true) {
    if (k.adimlar.kontrol === "hata") return { renk: "kirmizi", metin: "Kontrol 3 turda geçmedi", eylem: "surdur", rapor: true };
    const red = k.son_red;
    return {
      renk: "kirmizi",
      metin: `Kurgu taslağı 3 kez reddedildi${red !== undefined && red !== null && red !== "" ? `: ${red}` : ""}`,
      eylem: "surdur",
      rapor: false,
    };
  }
  if (k.durum === "durduruldu" || k.durum === "yarida") {
    return { renk: "sari", metin: k.durum === "durduruldu" ? "Durduruldu" : "Yarıda kaldı", eylem: "surdur", rapor: false };
  }
  if (k.hata !== null) return { renk: "kirmizi", metin: k.hata.ileti, eylem: "surdur", rapor: false };
  return null;
}
