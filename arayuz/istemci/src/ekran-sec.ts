import type { Rota } from "./yonlendirme";
import type { IsYaniti, Kesif } from "./tipler";

export type EkranAdi = "yeni" | "kesif" | "konu" | "metin" | "uretim" | "bitti";

export function ekranSec(r: Rota, kesif: Kesif | null, is: IsYaniti | null): EkranAdi {
  if (r.tur === "yeni") return "yeni";
  if (r.tur === "kesif") return kesif?.durum === "konu_bekliyor" ? "konu" : "kesif";
  const k = is?.kayit;
  if (k === undefined) return "uretim";
  if (k.asama === "metin_onayi" && k.durum === "bekliyor") return "metin";
  if (k.durum === "bitti") return "bitti";
  return "uretim";
}
