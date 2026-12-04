/** Alt alan adları ayrı kaynak sayılmaz. Son iki etiket muhafazakâr bir alt sınır verir. */
export function kaynakAlani(url: string): string {
  return new URL(url).hostname.replace(/\.+$/u, "").split(".").slice(-2).join(".");
}

export function bagimsizKaynakSayisi(urls: readonly string[]): number {
  return new Set(urls.map(kaynakAlani)).size;
}
