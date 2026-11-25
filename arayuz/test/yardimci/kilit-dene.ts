// Gerçek süreç testi için: `kilitAl`ı dener, sonucu yazar, kazanırsa kilidi bir süre tutar.
// Kullanım: node --import tsx kilit-dene.ts <isler> <basla-dosyasi>
// Açılış bitince "hazir" yazar ve başla dosyası oluşana kadar bekler (eşzamanlı başlangıç için bariyer; sabit bekleme yok).
import fs from "node:fs";
import { kilitAl } from "../../src/ana.js";

const [isler, basla] = process.argv.slice(2);
console.log("hazir");
const bekleme = new Int32Array(new SharedArrayBuffer(4));
while (!fs.existsSync(basla!)) Atomics.wait(bekleme, 0, 0, 2);
const k = { depo: "", isler: isler!, kuyruk: "", inceleme: "", kesif: "", islenen: "" };
try {
  const birak = kilitAl(k);
  console.log("kazandi");
  setTimeout(() => {
    birak();
    process.exit(0);
  }, 1500);
} catch {
  console.log("reddedildi");
}
