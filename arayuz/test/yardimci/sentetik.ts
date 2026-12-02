import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Kokler } from "../../src/yollar.js";

export type SentetikIs = {
  koklar: Kokler;
  ad: string;
  is: string;
  ses: string;
  muzik: string;
  kaynakA: string;
  kaynakB: string;
};

const METIN =
  "There's a ghost train in GTA 6, but you only see it at night. Wait by the old tracks. Listen for a whistle. Then it appears.";

/** Metni 5,8 sn'ye eşit aralıkla yayan kelime zamanları (sentetik anlatım 6 sn). */
export function kelimeZamanlari(metin: string): { word: string; start: number; end: number }[] {
  const kelimeler = metin.split(/\s+/).filter((k) => k !== "");
  const adim = 5.8 / kelimeler.length;
  return kelimeler.map((word, i) => ({
    word,
    start: Number((i * adim).toFixed(3)),
    end: Number(((i + 1) * adim - 0.02).toFixed(3)),
  }));
}

function ffmpeg(arg: string[]): void {
  const s = spawnSync("ffmpeg", ["-v", "error", "-y", ...arg], { shell: false, encoding: "utf8" });
  if (s.status !== 0) throw new Error(`ffmpeg başarısız: ${s.stderr}`);
}

/** `hedef` altında 6 sn'lik sentetik bir iş kurar (iki kaynak, anlatım/müzik sesi, kelime zamanı, kaynaklar.json, metin.txt). */
export function sentetikIs(hedef: string, ad = "deneme", metin = METIN): SentetikIs {
  return isKur(hedef, ad, metin, ({ kaynakA, kaynakB, ses, muzik }) => {
    ffmpeg(["-f", "lavfi", "-i", "testsrc=duration=6:size=1280x720:rate=30", "-pix_fmt", "yuv420p", kaynakA]);
    ffmpeg(["-f", "lavfi", "-i", "testsrc2=duration=6:size=1280x720:rate=30", "-pix_fmt", "yuv420p", kaynakB]);
    ffmpeg(["-f", "lavfi", "-i", "sine=frequency=220:duration=6", "-ar", "44100", ses]);
    ffmpeg(["-f", "lavfi", "-i", "sine=frequency=440:duration=6", "-ar", "44100", muzik]);
  });
}

export function sahteUretimIsi(hedef: string, ad: string): SentetikIs {
  return isKur(hedef, ad, METIN, ({ kaynakA, kaynakB, ses, muzik }) => {
    writeFileSync(kaynakA, "kaynak A");
    writeFileSync(kaynakB, "kaynak B");
    writeFileSync(ses, "anlatım");
    writeFileSync(muzik, "müzik");
  });
}

function isKur(hedef: string, ad: string, metin: string, medyayiYaz: (yollar: SentetikIs) => void): SentetikIs {
  const koklar: Kokler = {
    depo: hedef,
    isler: join(hedef, "isler"),
    kuyruk: join(hedef, "kuyruk"),
    inceleme: join(hedef, "inceleme"),
    kesif: join(hedef, "kesif"),
    islenen: join(hedef, "islenen.jsonl"),
  };
  const is = join(koklar.isler, ad);
  for (const d of ["kaynak", "ses", "zaman"]) mkdirSync(join(is, d), { recursive: true });

  const kaynakA = join(is, "kaynak", "A.mp4");
  const kaynakB = join(is, "kaynak", "B.mp4");
  const ses = join(is, "ses", "anlatim.wav");
  const muzik = join(is, "ses", "muzik.wav");
  const sonuc = { koklar, ad, is, ses, muzik, kaynakA, kaynakB };
  medyayiYaz(sonuc);

  const words = kelimeZamanlari(metin);
  writeFileSync(join(is, "zaman", "anlatim.json"), JSON.stringify({ words }, null, 1) + "\n");

  const kaynak = (dosya: string, kanal: string, etiket: string, id: string) => ({
    dosya,
    kanal,
    etiket,
    url: `https://www.youtube.com/watch?v=${id}`,
    baslik: `Ghost train in GTA 6 (${kanal})`,
  });
  const kaynaklar = {
    A: kaynak("kaynak/A.mp4", "Kanal A", "@kanala", "AAAAAAAAAAA"),
    B: kaynak("kaynak/B.mp4", "Kanal B", "@kanalb", "BBBBBBBBBBB"),
  };
  writeFileSync(join(is, "kaynaklar.json"), JSON.stringify(kaynaklar, null, 1) + "\n");
  writeFileSync(join(is, "metin.txt"), metin + "\n");

  return sonuc;
}
