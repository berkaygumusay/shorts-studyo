// Kullanıcının metin düzenlemesi, ekran bileşeni yeniden kurulsa da (iş sirada -> bekliyor) kalsın diye bellekte
// ve sessionStorage'da tutulur. Düzenleme yalnız yazıldığı taslağın sha'sı için geçerlidir.
type Giris = { sha: string; metin: string };

const bellek = new Map<string, Giris>();
const anahtar = (ad: string): string => `taslak:${ad}`;

export function duzenlemeAl(ad: string, sha: string): string | null {
  let g = bellek.get(ad);
  if (g === undefined) {
    try {
      const ham = sessionStorage.getItem(anahtar(ad));
      const j = ham === null ? null : (JSON.parse(ham) as Partial<Giris> | null);
      if (j !== null && typeof j.sha === "string" && typeof j.metin === "string") g = { sha: j.sha, metin: j.metin };
    } catch {
      // depolama yok ya da bozuk: yok say
    }
  }
  return g !== undefined && g.sha === sha ? g.metin : null;
}

export function duzenlemeYaz(ad: string, sha: string, metin: string): void {
  bellek.set(ad, { sha, metin });
  try {
    sessionStorage.setItem(anahtar(ad), JSON.stringify({ sha, metin }));
  } catch {
    // depolama dolu ya da kapalı: bellek yeter
  }
}

export function duzenlemeSil(ad: string): void {
  bellek.delete(ad);
  try {
    sessionStorage.removeItem(anahtar(ad));
  } catch {
    // yok say
  }
}
