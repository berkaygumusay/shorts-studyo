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
  for (const ad of ["HOME", "USER", "LOGNAME", "LANG", "LC_ALL", "TMPDIR", "UV_OFFLINE", "UV_CACHE_DIR"]) {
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

export function adGecerli(ad: string): boolean {
  return AD_DESENI.test(ad);
}

export function isYolu(k: Kokler, ad: string): string {
  if (!adGecerli(ad)) throw new GecersizGirdi(`geçersiz iş adı: ${ad}`);
  return path.join(k.isler, ad);
}
