// Kullanıcının metin düzenlemesi, ekran bileşeni yeniden kurulsa da (iş sirada -> bekliyor) kalsın diye bellekte
// ve sessionStorage'da tutulur. Düzenleme yalnız yazıldığı taslağın sha'sıyla birlikte saklanır; sha farklıysa kullanıcıya çakışma olarak gösterilir.
export type Giris = { sha: string; metin: string; gonderilen: string | null };

const bellek = new Map<string, Giris>();
const anahtar = (ad: string): string => `taslak:${ad}`;

/** Kayıtlı düzenleme, hangi taslak sha'sına dayandığıyla birlikte. `gonderilen`: en son onaya gönderilen metin. */
export function duzenlemeAl(ad: string): Giris | null {
  const g = bellek.get(ad);
  if (g !== undefined) return g;
  try {
    const ham = sessionStorage.getItem(anahtar(ad));
    const j = ham === null ? null : (JSON.parse(ham) as Partial<Giris> | null);
    if (j !== null && typeof j.sha === "string" && typeof j.metin === "string") {
      return { sha: j.sha, metin: j.metin, gonderilen: typeof j.gonderilen === "string" ? j.gonderilen : null };
    }
  } catch {
    // depolama yok ya da bozuk: yok say
  }
  return null;
}

/** `gonderilen` verilmezse öncekisi korunur. */
export function duzenlemeYaz(ad: string, sha: string, metin: string, gonderilen?: string): void {
  const g: Giris = { sha, metin, gonderilen: gonderilen ?? duzenlemeAl(ad)?.gonderilen ?? null };
  bellek.set(ad, g);
  try {
    sessionStorage.setItem(anahtar(ad), JSON.stringify(g));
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
