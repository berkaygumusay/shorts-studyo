// Kapı ihlallerinin tek sınıflandırması: hem iş akışı hem keşif akışı aynı kuralı kullanır.
import fs from "node:fs";
import path from "node:path";
import type { KapiIhlali } from "./hatalar.js";
import type { IsKaydi } from "./tipler.js";
import { adGecerli, gercekYol, icinde } from "./yollar.js";

export type IhlalSinifi = {
  /** true: ihlal (geçerli) iş dizininin DIŞINDA ya da sınıflandırılamadı -> sunucu kilitlenir. */
  disarida: boolean;
  /** İhlal yollarının altında kaldığı, şu anki işten başka işler (geçerli iş adları, sıralı, tekrarsız). */
  kurbanlar: string[];
};

/** KapiIhlali yolları: göreli olanlar (onayliMetniDogrula) iş kökü `isler/` altında çözülür. */
function ihlalYollari(h: KapiIhlali, kok: string): string[] {
  return h.ihlaller.map((i) => (path.isAbsolute(i.yol) ? i.yol : path.resolve(kok, i.yol)));
}

/**
 * `islerGercek`: başlangıçta bir kez çözülmüş `isler/` kökü (ajan çalıştıktan sonra yeniden çözülmez). `ad`: şu anki
 * iş (keşif ajanının hiçbir izinli yolu olmadığı için `null`). İş dizini `<gerçek isler>/<ad>` olarak kurulur ve
 * izlenmez; iş dizini gerçek bir dizin değilse (bağ, dosya, yok) ya da bir ihlal yolu iş dizininin kendisiyse
 * de dışarıda sayılır. Yollar sözcüksel karşılaştırılır (bağ çözümü yok).
 */
export function ihlaliSinifla(o: { islerGercek: string; isler: string; ad: string | null; ihlal: KapiIhlali }): IhlalSinifi {
  const { islerGercek: kok, ad } = o;
  const kurbanlar = new Set<string>();
  let yollar: string[];
  try {
    yollar = ihlalYollari(o.ihlal, kok).map((y) => path.resolve(y));
  } catch {
    return { disarida: true, kurbanlar: [] };
  }
  for (const c of yollar) {
    const g = path.relative(kok, c);
    if (g === "" || g === ".." || g.startsWith(".." + path.sep) || path.isAbsolute(g)) continue;
    const ilk = g.split(path.sep)[0] ?? "";
    if (ilk !== ad && adGecerli(ilk)) kurbanlar.add(ilk);
  }
  const sirali = [...kurbanlar].sort();
  if (ad === null) return { disarida: true, kurbanlar: sirali };
  try {
    // Kök (ya da üst dizinlerinden biri) taşındıysa hiçbir yola güvenilmez.
    if (gercekYol(o.isler) !== kok) return { disarida: true, kurbanlar: sirali };
    const kendi = path.join(kok, ad);
    if (!fs.lstatSync(kendi).isDirectory()) return { disarida: true, kurbanlar: sirali };
    const disarida = yollar.some((c) => c === kendi || !icinde(c, kendi));
    return { disarida, kurbanlar: sirali };
  } catch {
    return { disarida: true, kurbanlar: sirali };
  }
}

export const KURBAN_ILETISI = "başka bir ajan bu işi değiştirdi";

/** Başka bir ajanın kurbanı olan işin kaydı: kurcalandı, hata, açıklayıcı ileti. */
export function kurbanKaydi(kayit: IsKaydi): IsKaydi {
  return { ...kayit, durum: "hata", kurcalandi: true, hata: { adim: null, ileti: KURBAN_ILETISI } };
}
