// Güvenilmez ajanın yazabildiği dosyaları okumak için tek okuyucu: yalnız tek bağlı düz dosya okunur.
import nodeFs from "node:fs";

export type DuzOkuma = { tur: "yok" } | { tur: "dosya"; bytes: Buffer; kesik?: boolean } | { tur: "baska" };

/**
 * Önce lstat: yalnız tek bağlı düz dosya açılır. Açılış `O_NONBLOCK | O_NOFOLLOW`'dur ve açılan tanıtıcıda yeniden
 * `fstat` yapılır (lstat ile açılış arasında FIFO/bağ ile değiştirilen yol hiçbir zaman okunmaz, sunucu bir yazıcıyı
 * bekleyip donmaz). Dizin, bağ, FIFO, soket, aygıt, sert bağlı dosya `baska` sayılır. `lstat` yalnız test içindir.
 */
export function duzDosyaOku(yol: string, lstat: typeof nodeFs.lstatSync = nodeFs.lstatSync, enFazla?: number): DuzOkuma {
  let st: nodeFs.Stats;
  try {
    st = lstat(yol);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { tur: "yok" };
    return { tur: "baska" };
  }
  if (!st.isFile() || st.nlink !== 1) return { tur: "baska" };
  let fd: number | null = null;
  try {
    fd = nodeFs.openSync(yol, nodeFs.constants.O_RDONLY | nodeFs.constants.O_NONBLOCK | nodeFs.constants.O_NOFOLLOW);
    const st2 = nodeFs.fstatSync(fd);
    if (!st2.isFile() || st2.nlink !== 1) return { tur: "baska" };
    if (enFazla === undefined) return { tur: "dosya", bytes: nodeFs.readFileSync(fd) };
    // Boyut önce denetlenir: yalnız ilk `enFazla` bayt okunur (dev dosya belleğe alınmaz); fazlası `kesik` ile bildirilir.
    const oku = Math.min(st2.size, enFazla);
    const tampon = Buffer.alloc(oku);
    let n = 0;
    while (n < oku) {
      const r = nodeFs.readSync(fd, tampon, n, oku - n, n);
      if (r <= 0) break;
      n += r;
    }
    return { tur: "dosya", bytes: tampon.subarray(0, n), kesik: st2.size > enFazla };
  } catch {
    return { tur: "baska" };
  } finally {
    if (fd !== null) nodeFs.closeSync(fd);
  }
}
