const KIMLIK = /^[A-Za-z0-9_-]{11}$/;

/** Ajan kaynaklı bağlantı: yalnız ayrıştırılabilen `https:`; aksi halde null (düz metin gösterilir). */
export function guvenliBaglanti(url: string): string | null {
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/** Küçük resim yalnız 11 karakterlik video kimliğinden; CSP'nin izin verdiği tek konak. */
export function kucukResim(id: string): string | null {
  return KIMLIK.test(id) ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : null;
}
