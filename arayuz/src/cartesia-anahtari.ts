import { SirHatasi, type SirDeposu } from "./sir-araci.js";

export const CARTESIA_ONBELLEK_KACAGI = 75;
export const CARTESIA_ONBELLEK_ORTAMI = { STUDYO_CARTESIA_ONBELLEK: "1" };
export const CARTESIA_ANAHTARI_YOK = "Cartesia API anahtarı yok: CARTESIA_API_KEY ver (Stüdyo uygulaması anahtarı kendisi verir)";

export async function cartesiaAnahtariOku(araci: Pick<SirDeposu, "oku"> | undefined, terminalAnahtari?: string): Promise<string> {
  let anahtar = terminalAnahtari;
  if (araci !== undefined) {
    try {
      anahtar = (await araci.oku("cartesia")) ?? undefined;
    } catch (hata) {
      // Aracı varken kopsa bile terminal anahtarına düşülmez (sözleşme §6: ortam anahtarı yalnız aracısız açılışta).
      throw new Error(`Cartesia API anahtarına erişilemedi${hata instanceof SirHatasi ? ` (${hata.kod})` : ""}`);
    }
  }
  if (!anahtar?.trim() || anahtar.includes("\0")) throw new Error(CARTESIA_ANAHTARI_YOK);
  return anahtar.trim();
}
