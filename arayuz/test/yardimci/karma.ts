import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gercekCalistirici, type Calistirici } from "../../src/motor.js";
import { SahteAjan, senaryoyuYukle, type SahteAdim } from "./sahte-ajan.js";
import { kelimeZamanlari, sentetikIs, type SentetikIs } from "./sentetik.js";

// Karma çalıştırıcı: gerçek motor (kimlik, dogrula, onayla, muzik-gecici, kur, kontrol, paket), sahte ağ/ücretli adımlar
// (tara, topla, seslendir, sik, zaman, yt-dlp). Uçtan uca test ve native uygulama duman sunucusu ortak kullanır.

const SAYFA = path.dirname(fileURLToPath(import.meta.url));
export const GERCEK_DEPO = path.resolve(SAYFA, "..", "..", "..");
export const KAYITLAR = path.join(SAYFA, "..", "kayitlar");
const OYUN_KLASORU = "red-dead-redemption-2";
export const ONAYLI_METIN = (senaryoyuYukle(KAYITLAR).metin as SahteAdim).cikti as { metin: string };

/** Kayıtlı yanıtlarla çalışan sahte ajan; `uygulamaKur({ ajan })` ile enjekte edilir (ürün kodunda sahte kip yoktur). */
export const kayitliSahteAjan = (): SahteAjan => new SahteAjan(senaryoyuYukle(KAYITLAR));

const GERCEK_KOMUTLAR = new Set(["kimlik", "dogrula", "onayla", "muzik-gecici", "kur", "kontrol", "paket"]);

// Kayıtlı "konu" çıktısındaki video kimlikleri; her biri ayrı kanaldan.
const VIDEOLAR = ["KdiQCp0mqqk", "FBZoLWlJriY", "pRbBbJ4KesY", "IkV3i_sF4mc", "ZnUfAOcKaLM"];
const videoBilgisi = (id: string, tara = false) => ({
  id,
  url: `https://www.youtube.com/watch?v=${id}`,
  baslik: `The Ghost Train in RDR2 (${id})`,
  kanal: `Kanal ${id}`,
  kanal_kimligi: `UC${id}`,
  sure: tara ? 400 : 300,
});

function ffmpeg(arg: string[]): void {
  const s = spawnSync("ffmpeg", ["-v", "error", "-y", ...arg], { shell: false, encoding: "utf8" });
  if (s.status !== 0) throw new Error(`ffmpeg başarısız: ${s.stderr}`);
}

export function karmaCalistirici(medya: SentetikIs, argvler: string[][]): Calistirici {
  return async (komut, arg, s) => {
    if (komut === "yt-dlp") {
      // Ağ yok: yt-dlp yalnız `-j ... <url>` ile sorgulanır ve tek satır bilgi döner.
      const id = /v=([A-Za-z0-9_-]{11})$/.exec(arg.at(-1) ?? "")?.[1];
      const v = id !== undefined && VIDEOLAR.includes(id) ? videoBilgisi(id) : undefined;
      if (v === undefined) return { kod: 1, out: "", err: "sahte yt-dlp: bilinmeyen video" };
      const j = { id: v.id, webpage_url: v.url, title: v.baslik, channel: v.kanal, channel_id: v.kanal_kimligi, duration: v.sure };
      return { kod: 0, out: JSON.stringify(j) + "\n", err: "" };
    }
    if (path.basename(komut) !== "motor.sh") return { kod: 127, out: "", err: `sahte çalıştırıcı: beklenmeyen komut ${komut}` };
    argvler.push(arg);
    const komutAdi = arg[0] ?? "";
    if (GERCEK_KOMUTLAR.has(komutAdi)) return gercekCalistirici(komut, arg, s);

    const isler = s.env.MOTOR_ISLER!;
    const J = path.join(isler, arg[1] ?? "yok");
    switch (komutAdi) {
      case "tara": {
        const dizin = path.join(s.env.MOTOR_KUYRUK!, OYUN_KLASORU);
        fs.mkdirSync(dizin, { recursive: true });
        const yol = path.join(dizin, "tarama-sahte.jsonl");
        const satir = {
          id: `${OYUN_KLASORU}--tarama-ornegi`,
          ornek_baslik: "Red Dead Redemption 2 hidden mystery",
          videolar: [videoBilgisi("pRbBbJ4KesY", true)],
          makine_puani: 10,
          kara_liste_isareti: [],
          oyun: { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: ["RDR 2"], yayinci: "Rockstar Games" },
          tur: "gizem",
        };
        fs.writeFileSync(yol, JSON.stringify(satir) + "\n");
        return { kod: 0, out: `bulundu: 1\n-> ${yol}\n`, err: "" };
      }
      case "topla": {
        const aday = arg[2]!;
        const onaylanan = path.join(s.env.MOTOR_KUYRUK!, aday.split("--")[0]!, "onaylanan.jsonl");
        const kayit = fs
          .readFileSync(onaylanan, "utf8")
          .split("\n")
          .filter((x) => x.trim() !== "")
          .map((x) => JSON.parse(x) as { id: string; oyun: unknown; tur: string; videolar: { id: string; url: string; baslik: string; kanal: string; kanal_kimligi: string }[] })
          .find((x) => x.id === aday);
        if (kayit === undefined) return { kod: 1, out: "", err: "sahte topla: aday onaylananlarda yok" };
        fs.mkdirSync(path.join(J, "kaynak"), { recursive: true });
        fs.copyFileSync(medya.kaynakA, path.join(J, "kaynak", "A.mp4"));
        fs.copyFileSync(medya.kaynakB, path.join(J, "kaynak", "B.mp4"));
        const kaynaklar: Record<string, unknown> = {};
        kayit.videolar.slice(0, 2).forEach((v, i) => {
          const harf = "AB"[i]!;
          kaynaklar[harf] = { dosya: `kaynak/${harf}.mp4`, kanal: v.kanal, kanal_kimligi: v.kanal_kimligi, etiket: `@kanal${harf.toLowerCase()}`, url: v.url, tarih: "20260101", sure: 6, baslik: v.baslik };
        });
        fs.writeFileSync(path.join(J, "kaynaklar.json"), JSON.stringify(kaynaklar, null, 1));
        const isJson = path.join(J, "is.json");
        const mevcut = fs.existsSync(isJson) ? (JSON.parse(fs.readFileSync(isJson, "utf8")) as Record<string, unknown>) : {};
        fs.writeFileSync(isJson, JSON.stringify({ ...mevcut, aday, oyun: kayit.oyun, tur: kayit.tur }, null, 1) + "\n");
        return { kod: 0, out: "{}\n", err: "" };
      }
      case "seslendir": {
        fs.mkdirSync(path.join(J, "ses", "anlatim"), { recursive: true });
        ffmpeg(["-f", "lavfi", "-i", "sine=frequency=220:duration=6", "-ar", "44100", path.join(J, "ses", "anlatim", "ham.mp3")]);
        fs.writeFileSync(path.join(J, "ses", "anlatim", "ham.json"), "{}");
        return { kod: 0, out: "", err: "" };
      }
      case "sik": {
        fs.mkdirSync(path.join(J, "ses"), { recursive: true });
        fs.copyFileSync(medya.ses, path.join(J, "ses", "anlatim.wav"));
        return { kod: 0, out: "", err: "" };
      }
      case "zaman": {
        // Kelime zamanları onaylı metinden (sentetik anlatım 6 sn).
        const metin = fs.readFileSync(path.join(J, "metin.txt"), "utf8");
        fs.mkdirSync(path.join(J, "zaman"), { recursive: true });
        fs.writeFileSync(path.join(J, "zaman", "anlatim.json"), JSON.stringify({ words: kelimeZamanlari(metin) }, null, 1) + "\n");
        return { kod: 0, out: "", err: "" };
      }
      default:
        return { kod: 2, out: "", err: `sahte çalıştırıcı: bilinmeyen motor komutu ${komutAdi}` };
    }
  };
}

/** Gerçek motor kaynaklarını geçici depoya kopyalar; kanal ve çalışma kökleri bu depo içindedir. */
export function geciciKurulum(t: string, port: number): { env: Record<string, string>; medya: SentetikIs } {
  const depo = path.join(t, "motor");
  fs.mkdirSync(depo);
  for (const g of ["motor.sh", "bin", "montaj", "ayar.json", ".python-version", "istemler", "izin", "kanallar/easter-egg-lab/kanal.json"]) {
    fs.cpSync(path.join(GERCEK_DEPO, g), path.join(depo, g), {
      recursive: true, filter: (y) => path.basename(y) !== "__pycache__" && path.basename(y) !== "izinler.jsonl",
    });
  }
  const kokler = { isler: path.join(depo, "isler"), kuyruk: path.join(depo, "kuyruk"), inceleme: path.join(depo, "inceleme"), kesif: path.join(depo, "kesif"), islenen: path.join(depo, "islenen.jsonl") };
  for (const d of [kokler.isler, kokler.kuyruk, kokler.inceleme, kokler.kesif]) fs.mkdirSync(d);
  const medya = sentetikIs(path.join(t, "medya"), "medya", ONAYLI_METIN.metin);
  const env: Record<string, string> = {
    ARAYUZ_TEST: "1",
    MOTOR_DEPO: depo,
    MOTOR_ISLER: kokler.isler,
    MOTOR_KUYRUK: kokler.kuyruk,
    MOTOR_INCELEME: kokler.inceleme,
    MOTOR_KESIF: kokler.kesif,
    MOTOR_ISLENEN: kokler.islenen,
    HOME: process.env.HOME ?? os.homedir(),
    UV_OFFLINE: "1",
    ARAYUZ_PORT: String(port),
  };
  for (const ad of ["TMPDIR", "UV_CACHE_DIR", "LANG", "LC_ALL"]) {
    const d = process.env[ad];
    if (d !== undefined) env[ad] = d;
  }
  return { env, medya };
}
