import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GecersizGirdi } from "./hatalar.js";

export type Kokler = {
  depo: string;
  isler: string;
  kuyruk: string;
  inceleme: string;
  kesif: string;
  islenen: string;
};

type Ortam = Record<string, string | undefined>;

export const AZAMI_DISK_GB = 2;

export function diskBosGbOku(k: Kokler): number {
  let durum: fs.StatsFs;
  try {
    durum = fs.statfsSync(k.isler);
  } catch {
    durum = fs.statfsSync(k.depo);
  }
  return (durum.bavail * durum.bsize) / 1024 ** 3;
}

// Bu dosyanın iki üst dizini: gerçek depo kökü (MOTOR_DEPO'dan bağımsız).
const GERCEK_DEPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const AD_DESENI = /^[a-z0-9][a-z0-9-]{0,63}$/;

function ayarli(env: Ortam, ad: string): string | undefined {
  const d = env[ad];
  return d === undefined || d === "" ? undefined : d;
}

// En yakın var olan atanın gerçek yolu + kalan bölümler (kök henüz yoksa da çalışır).
export function gercekYol(p: string): string {
  let mevcut = path.resolve(p);
  const kalan: string[] = [];
  for (;;) {
    try {
      return path.join(fs.realpathSync.native(mevcut), ...kalan.reverse());
    } catch (e) {
      const kod = (e as NodeJS.ErrnoException).code;
      if (kod !== "ENOENT" && kod !== "ENOTDIR") throw e;
      const ust = path.dirname(mevcut);
      if (ust === mevcut) return path.resolve(p);
      kalan.push(path.basename(mevcut));
      mevcut = ust;
    }
  }
}

export function icinde(yol: string, kok: string): boolean {
  const g = path.relative(kok, yol);
  const disarida = g === ".." || g.startsWith(".." + path.sep) || path.isAbsolute(g);
  return !disarida;
}

export function goreliYolGecerli(yol: string): boolean {
  return !path.posix.isAbsolute(yol) && !path.win32.isAbsolute(yol) &&
    !/[\\:\0]/.test(yol) && yol.split("/").every((parca) => parca !== "." && parca !== ".." && parca !== "");
}

/** Yol (henüz yoksa bile) gerçek depo içinde çözülüyor mu? Test kipi korumaları için. */
export function gercekDepoIcinde(yol: string): boolean {
  return icinde(gercekYol(yol), gercekYol(GERCEK_DEPO));
}

export function kokleriCoz(env: Ortam): Kokler {
  const depo = path.resolve(ayarli(env, "MOTOR_DEPO") ?? GERCEK_DEPO);
  const k: Kokler = {
    depo,
    isler: path.resolve(ayarli(env, "MOTOR_ISLER") ?? path.join(depo, "isler")),
    kuyruk: path.resolve(ayarli(env, "MOTOR_KUYRUK") ?? path.join(depo, "kuyruk")),
    inceleme: path.resolve(ayarli(env, "MOTOR_INCELEME") ?? path.join(depo, "inceleme")),
    kesif: path.resolve(ayarli(env, "MOTOR_KESIF") ?? path.join(depo, "kesif")),
    islenen: path.resolve(ayarli(env, "MOTOR_ISLENEN") ?? path.join(depo, "islenen.jsonl")),
  };
  if (env.ARAYUZ_TEST === "1") {
    const gercek = gercekYol(GERCEK_DEPO);
    for (const ad of ["isler", "kuyruk", "inceleme", "kesif", "islenen"] as const) {
      if (icinde(gercekYol(k[ad]), gercek)) {
        throw new Error(`test kipinde kök depo içinde: ${ad}`);
      }
    }
  }
  return k;
}

export function motorOrtami(k: Kokler, env: Ortam): Record<string, string> {
  const yollar: string[] = [];
  const venv = path.join(k.depo, ".venv", "bin");
  if (fs.existsSync(venv)) yollar.push(venv);
  yollar.push(path.join(os.homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin");

  const o: Record<string, string> = { PATH: yollar.join(":") };
  for (const ad of ["HOME", "USER", "LOGNAME", "LANG", "LC_ALL", "TMPDIR", "UV_OFFLINE", "UV_CACHE_DIR", "GTA6_TRANSKRIPT", "GTA6_WHISPER_MODEL", "GTA6_WHISPER_CPU"]) {
    const d = env[ad];
    if (d !== undefined) o[ad] = d;
  }
  o.PYTHONDONTWRITEBYTECODE = "1";
  o.MOTOR_ISLER = path.resolve(k.isler);
  o.MOTOR_KUYRUK = path.resolve(k.kuyruk);
  o.MOTOR_INCELEME = path.resolve(k.inceleme);
  o.MOTOR_KESIF = path.resolve(k.kesif);
  o.MOTOR_ISLENEN = path.resolve(k.islenen);
  return o;
}

/** Motorun (motor.sh + bin/*.py + montaj) PATH üzerinden çalıştırdığı araçlar. */
export const MOTOR_ARACLARI = ["bash", "python3", "uv", "ffmpeg", "ffprobe", "yt-dlp", "node", "npm", "npx"] as const;

/** Motorun PATH dizinleri (sıralı); `motorOrtami` ile aynı kaynak. */
export function motorYolDizinleri(k: Kokler, env: Ortam): string[] {
  return (motorOrtami(k, env).PATH ?? "").split(":").filter((d) => d !== "");
}

/**
 * `MOTOR_ARACLARI` için PATH'te (motorun gördüğü sırayla) bulunan ilk çalıştırılabilir düz dosya: bulunan yol ve (bağsa)
 * gerçek yolu. Bulunamayanlar ayrıca döner; çağıran bunları günlüğe yazar ve atlar.
 */
export function motorAraclariniCoz(k: Kokler, env: Ortam): { yollar: string[]; bulunamayan: string[] } {
  const dizinler = motorYolDizinleri(k, env);
  const yollar: string[] = [];
  const bulunamayan: string[] = [];
  for (const arac of MOTOR_ARACLARI) {
    let bulunan: string | null = null;
    for (const d of dizinler) {
      const aday = path.join(d, arac);
      try {
        fs.accessSync(aday, fs.constants.X_OK);
        if (!fs.statSync(aday).isFile()) continue;
        bulunan = aday;
        break;
      } catch {
        /* bu dizinde yok */
      }
    }
    if (bulunan === null) {
      bulunamayan.push(arac);
      continue;
    }
    yollar.push(bulunan);
    try {
      const gercek = fs.realpathSync.native(bulunan);
      if (gercek !== bulunan) yollar.push(gercek);
    } catch {
      /* gerçek yol çözülemedi: bağın kendisi korunur */
    }
  }
  return { yollar, bulunamayan };
}

export function adGecerli(ad: string): boolean {
  return AD_DESENI.test(ad);
}

export function isYolu(k: Kokler, ad: string): string {
  if (!adGecerli(ad)) throw new GecersizGirdi(`geçersiz iş adı: ${ad}`);
  return path.join(k.isler, ad);
}
