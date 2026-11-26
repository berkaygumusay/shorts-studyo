/** Koşul sağlanana kadar kısa aralıklarla yoklar (sabit uyku yerine); süre dolarsa hata fırlatır. */
export async function kosulBekle(kosul: () => boolean | Promise<boolean>, azamiMs = 5000, aralikMs = 10): Promise<void> {
  const bas = Date.now();
  for (;;) {
    if (await kosul()) return;
    if (Date.now() - bas > azamiMs) throw new Error(`koşul ${azamiMs} ms içinde sağlanmadı`);
    await new Promise((r) => setTimeout(r, aralikMs));
  }
}

/** Dosya var VE boş değil (oluşturma ile içerik yazımı arasındaki yarışı atlar); içeriği döner. */
export async function dosyaIcerigiBekle(yol: string, okuyucu: (yol: string) => string, azamiMs = 5000): Promise<string> {
  let icerik = "";
  await kosulBekle(() => {
    try {
      icerik = okuyucu(yol);
      return icerik.trim() !== "";
    } catch {
      return false;
    }
  }, azamiMs);
  return icerik;
}
