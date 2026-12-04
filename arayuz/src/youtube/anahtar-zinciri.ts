import { SirHatasi, type SirDeposu } from "../sir-araci.js";
import { YoutubeHatasi } from "./hata.js";

type Hesap = "istemci" | `kanal:${string}`;

export interface AnahtarZinciri {
  oku(hesap: Hesap): Promise<string | null>;
  yaz(hesap: Hesap, deger: string): Promise<void>;
  sil(hesap: Hesap): Promise<void>;
}

const sahteDepolar = new WeakMap<NodeJS.ProcessEnv, Map<Hesap, string>>();

export function youtubeTestKipi(env: NodeJS.ProcessEnv): boolean {
  return env.ARAYUZ_TEST === "1" || process.env.ARAYUZ_TEST === "1";
}

export function anahtarZinciri(env: NodeJS.ProcessEnv, araci?: SirDeposu): AnahtarZinciri {
  if (youtubeTestKipi(env) || env.ANAHTAR_ZINCIRI === "bellek") {
    const depo = sahteDepolar.get(env) ?? new Map<Hesap, string>();
    sahteDepolar.set(env, depo);
    return {
      oku: async (hesap) => depo.get(hesap) ?? null,
      yaz: async (hesap, deger) => { depo.set(hesap, deger); },
      sil: async (hesap) => { depo.delete(hesap); },
    };
  }
  async function araciIslemi<T>(islem: (depo: SirDeposu) => Promise<T>): Promise<T> {
    if (araci === undefined) throw new YoutubeHatasi("sir_araci_yok");
    try {
      return await islem(araci);
    } catch (hata) {
      throw new YoutubeHatasi(hata instanceof SirHatasi && hata.kod === "araci_yok" ? "sir_araci_yok" : "anahtar_zinciri");
    }
  }
  return {
    oku: (hesap) => araciIslemi((depo) => depo.oku(`youtube:${hesap}`)),
    yaz: (hesap, deger) => araciIslemi((depo) => depo.yaz(`youtube:${hesap}`, deger)),
    sil: (hesap) => araciIslemi((depo) => depo.sil(`youtube:${hesap}`)),
  };
}
