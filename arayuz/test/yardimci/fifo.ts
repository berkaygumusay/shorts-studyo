// FIFO testleri için ortak yardımcılar: mkfifo yoksa test ATLANIR (sessizce geçmez); yazıcı çocuk süreç, FIFO'yu
// bloklayarak okuyan bir gerileme testin kendisini sonsuza dek dondurmasın diye sınırlı ömürlüdür.
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function mkfifoDene(): boolean {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "fifo-dene-"));
  try {
    execFileSync("mkfifo", [path.join(d, "f")], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
}

/** `it.skipIf(!MKFIFO_VAR)` ile kullanılır. */
export const MKFIFO_VAR = mkfifoDene();

export function fifoYap(yol: string): void {
  execFileSync("mkfifo", [yol]);
}

/**
 * FIFO'nun yazma ucunu `omurSn` saniye açık tutan çocuk süreç (açılış okuyucu gelene dek bekler). Blokaj yapan bir okuyucu en
 * çok bu süre takılır; çağıran `finally` içinde `.kill()` eder.
 */
export function fifoYazicisi(yol: string, omurSn = 3): ChildProcess {
  return spawn("/bin/sh", ["-c", `exec 3>"$1"; sleep ${omurSn}`, "sh", yol], { stdio: "ignore" });
}
