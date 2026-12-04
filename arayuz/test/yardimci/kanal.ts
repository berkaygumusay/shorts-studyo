import fs from "node:fs";
import path from "node:path";
import type { KesitKanali } from "../../src/kanallar.js";

export function kanalYaz(kok: string, kimlik: string, veri: unknown): void {
  const dizin = path.join(kok, kimlik);
  fs.mkdirSync(dizin, { recursive: true });
  fs.writeFileSync(path.join(dizin, "kanal.json"), JSON.stringify(veri));
}

export const KESIT: KesitKanali = {
  kimlik: "easter-egg-lab", ad: "Easter Egg Lab", kullanici_adi: "@easteregg_lab",
  platformlar: ["youtube-shorts"], dil: "en", diller: ["en"], uretim_turu: "kesit",
  marka: { logo: null, renkler: {} },
  yayin: { youtube_kanal_kimligi: null, sabit_hashtag: [], kategori: "20", cocuklara_ozel: false },
  kesit: { kokler: {
    isler: "kanallar/easter-egg-lab/isler", inceleme: "kanallar/easter-egg-lab/inceleme",
    kuyruk: "kanallar/easter-egg-lab/kuyruk", kesif: "kanallar/easter-egg-lab/kesif", islenen: "kanallar/easter-egg-lab/islenen.jsonl",
  } },
};

export function kesitKanaliYaz(depo: string, ek: Partial<KesitKanali> = {}): void {
  const kanal = { ...KESIT, ...ek };
  kanalYaz(path.join(depo, "kanallar"), kanal.kimlik, kanal);
}
