// Gerçek süreç testi için: `kilitAl`ı dener, sonucu yazar, kazanırsa kilidi bir süre tutar.
// Kullanım: node --import tsx kilit-dene.ts <isler> <baslangic-epoch-ms>
import { kilitAl } from "../../src/ana.js";

const [isler, baslangic] = process.argv.slice(2);
const hedef = Number(baslangic);
while (Date.now() < hedef) {
  /* eşzamanlı başlangıç için meşgul bekleme */
}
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
