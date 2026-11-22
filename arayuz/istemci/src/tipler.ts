// Sunucu türleri yalnız tür olarak alınır (zod istemci paketine girmez).
import type { MetinCiktisi } from "../../src/semalar";
import type { Adim, AdimDurumu, IsEkleri, IsKaydi, Kesif, Konu, Olay, Yayin } from "../../src/tipler";

export type { Adim, AdimDurumu, IsEkleri, IsKaydi, Kesif, Konu, Olay, Yayin, MetinCiktisi };

export type DurumYaniti = {
  kesifler: { kimlik: string; girdi: string; durum: Kesif["durum"]; oyun: Kesif["oyun"]; olusturma: string }[];
  isler: {
    ad: string;
    aday: string;
    baslik: string;
    tur: string;
    oyun: IsKaydi["oyun"];
    kesif: string;
    asama: IsKaydi["asama"];
    durum: IsKaydi["durum"];
    guncelleme: string;
  }[];
  sira: { calisan: string | null; bekleyenler: string[] };
  disk_bos_gb: number;
  ajan: "sahte" | "gercek";
  kilitli: boolean;
  kilit_nedeni: string | null;
};

export type IsYaniti = {
  kayit: IsKaydi;
  taslak: { cikti: MetinCiktisi; sha: string } | null;
  taslak_okunamadi?: true;
  onayli_metin: string | null;
} & IsEkleri;

export type TurBilgisi = { anahtar: string; ad: string; aciklama: string; uretilebilir: boolean };
