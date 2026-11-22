const CUMLE_SONU = /^[\s\S]*?[.!?…](?=\s|$)/;

/** Metnin ilk cümlesi (işaret dahil; baştaki boşluk atılır). Cümle sonu yoksa tüm metin. */
export function ilkCumle(metin: string): string {
  const m = metin.trimStart();
  return CUMLE_SONU.exec(m)?.[0] ?? m;
}

/** İlk cümleyi `yeni` ile değiştirir; baştaki boşluk ve kalan metin korunur. */
export function ilkCumleyiDegistir(metin: string, yeni: string): string {
  const bas = metin.length - metin.trimStart().length;
  return metin.slice(0, bas) + yeni + metin.slice(bas + ilkCumle(metin).length);
}

/** Her cümlenin ilk geçtiği yer; çakışmasız, sıralı. Bulunmayan cümle yok sayılır. */
export function vurgula(metin: string, cumleler: string[]): { metin: string; uyari: boolean }[] {
  const aralik = cumleler
    .map((c) => ({ bas: c === "" ? -1 : metin.indexOf(c), son: 0, c }))
    .filter((a) => a.bas >= 0)
    .map((a) => ({ ...a, son: a.bas + a.c.length }))
    .sort((x, y) => x.bas - y.bas);
  const parcalar: { metin: string; uyari: boolean }[] = [];
  let imlec = 0;
  for (const a of aralik) {
    if (a.bas < imlec) continue;
    if (a.bas > imlec) parcalar.push({ metin: metin.slice(imlec, a.bas), uyari: false });
    parcalar.push({ metin: a.c, uyari: true });
    imlec = a.son;
  }
  if (imlec < metin.length || parcalar.length === 0) parcalar.push({ metin: metin.slice(imlec), uyari: false });
  return parcalar;
}

export function kelimeSayisi(metin: string): number {
  return metin.split(/\s+/).filter((k) => k !== "").length;
}

export function tahminiSaniye(metin: string): number {
  return Math.round(kelimeSayisi(metin) / 2.8);
}
