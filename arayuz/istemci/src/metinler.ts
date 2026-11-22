import type { Adim, IsKaydi, Kesif } from "./tipler";

export const ADIM_SIRASI: readonly Adim[] = ["onay", "topla", "metin", "seslendir", "sik", "zaman", "muzik", "kurgu", "kur", "kontrol", "paket", "temizlik"];

export const ADIM_ADLARI: Record<Adim, string> = {
  onay: "Konu onayı",
  topla: "İndirme ve döküm",
  metin: "Metin",
  seslendir: "Seslendirme",
  sik: "Sessizlik kırpma",
  zaman: "Zamanlama",
  muzik: "Geçici müzik",
  kurgu: "Kurgu",
  kur: "Render",
  kontrol: "Kontrol",
  paket: "Paket",
  temizlik: "Temizlik",
};

export const DISK_ESIGI_GB = 2;

export const KILIT_PERDESI_ILETISI = "isler/.arayuz.kilitli dosyasını incele, sil, sonra aç";

export function kesifEtiketi(k: Pick<Kesif, "durum">): string {
  switch (k.durum) {
    case "calisiyor":
      return "çalışıyor";
    case "oyun_bekliyor":
      return "oyun seçimi";
    case "tur_bekliyor":
      return "tür seçimi";
    case "taraniyor":
      return "taranıyor";
    case "konu_bekliyor":
      return "konu seçimi";
    case "hata":
      return "hata";
  }
}

export function isEtiketi(i: Pick<IsKaydi, "durum" | "asama">): string {
  switch (i.durum) {
    case "bitti":
      return "paketlendi";
    case "sirada":
      return "sırada";
    case "bekliyor":
      return i.asama === "metin_onayi" ? "metin onayı" : "bekliyor";
    case "calisiyor":
      return i.asama === "uretim" ? "üretimde" : "hazırlıkta";
    case "hata":
      return "hata";
    case "goruntu_yetersiz":
      return "görüntü yetersiz";
    case "durduruldu":
      return "durduruldu";
    case "yarida":
      return "yarıda";
  }
}

export function tarihBicimi(iso: string): string {
  const t = new Date(iso);
  return Number.isNaN(t.getTime()) ? iso : t.toLocaleString("tr-TR");
}
