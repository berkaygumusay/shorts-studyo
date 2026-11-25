// Süreç grubunun DIŞINA kaçan (kendi oturumunda) bir torun başlatır; torun stdout/stderr borusunu açık tutar.
// argv: <ebeveyn pid dosyası> <torun pid dosyası>
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const torun = spawn("sleep", ["12"], { detached: true, stdio: ["ignore", 1, 2] });
writeFileSync(process.argv[3], String(torun.pid));
torun.unref();
writeFileSync(process.argv[2], String(process.pid));
// Sızıntı güvencesi: üst süreç ölürse (ppid 1) ya da ~30 sn sonra kendiliğinden çıkar.
const bas = Date.now();
setInterval(() => {
  if (process.ppid === 1 || Date.now() - bas > 30_000) process.exit(0);
}, 1000);
