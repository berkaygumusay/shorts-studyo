import { setImmediate } from "node:timers/promises";
import type { BilinenOlayEki } from "./tipler.js";

type SesZarfi = Extract<BilinenOlayEki, { cesit: "ses_zarfi" }>;
const TEPE_AZAMI = 600;
const PCM_ALT_TURU = "0100000000001000800000aa00389b71";

/** WAVE PCM, ffmpeg'in 24 bit WAVE_FORMAT_EXTENSIBLE çıktısı dahil. */
export async function sesZarfi(wav: Buffer): Promise<SesZarfi | null> {
  if (wav.length < 12 || wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE") return null;
  const riffSonu = wav.readUInt32LE(4) + 8;
  if (riffSonu > wav.length) return null;
  let bicim: Buffer | undefined;
  let ses: Buffer | undefined;
  let parca = 0;
  for (let bas = 12; bas + 8 <= riffSonu;) {
    if (++parca % 4096 === 0) await setImmediate();
    const ad = wav.toString("ascii", bas, bas + 4);
    const boyut = wav.readUInt32LE(bas + 4);
    const son = bas + 8 + boyut;
    if (son > riffSonu) return null;
    if (ad === "fmt " && bicim === undefined) bicim = wav.subarray(bas + 8, son);
    if (ad === "data" && ses === undefined) ses = wav.subarray(bas + 8, son);
    if (bicim !== undefined && ses !== undefined) break;
    bas = son + (boyut % 2);
  }
  if (bicim === undefined || bicim.length < 16 || ses === undefined) return null;
  const tur = bicim.readUInt16LE(0);
  if (tur !== 1 && !(tur === 0xfffe && bicim.length >= 40 && bicim.toString("hex", 24, 40) === PCM_ALT_TURU)) return null;

  const kanallar = bicim.readUInt16LE(2);
  const hiz = bicim.readUInt32LE(4);
  const kareBoyutu = bicim.readUInt16LE(12);
  const bit = bicim.readUInt16LE(14);
  const bayt = bit / 8;
  if (![8, 16, 24, 32].includes(bit) || kanallar === 0 || hiz === 0 || kareBoyutu !== kanallar * bayt || ses.length % kareBoyutu !== 0) return null;
  const kareler = ses.length / kareBoyutu;
  if (kareler === 0) return null;

  const aralikMs = Math.ceil(kareler * 1000 / (hiz * TEPE_AZAMI));
  const aralikPaydasi = aralikMs * hiz;
  const tepe: number[] = Array(Math.ceil(kareler * 1000 / aralikPaydasi)).fill(0);
  const olcek = 2 ** (bit - 1);
  let sonrakiDurak = 64 * 1024;
  for (let kare = 0; kare < kareler; kare++) {
    if (kare * kareBoyutu >= sonrakiDurak) {
      await setImmediate();
      sonrakiDurak = kare * kareBoyutu + 64 * 1024;
    }
    const indis = Math.floor(kare * 1000 / aralikPaydasi);
    let enYuksek = tepe[indis]!;
    for (let baytKonumu = kare * kareBoyutu, son = baytKonumu + kareBoyutu; baytKonumu < son; baytKonumu += bayt) {
      const ornek = bit === 8 ? ses.readUInt8(baytKonumu) - 128 : ses.readIntLE(baytKonumu, bayt);
      enYuksek = Math.max(enYuksek, Math.abs(ornek) / olcek);
    }
    tepe[indis] = enYuksek;
  }
  return { cesit: "ses_zarfi", ornek_araligi_ms: aralikMs, tepe_degerleri: tepe };
}
