import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { duzDosyaOku } from "./duz-dosya.js";
import { GecersizGirdi } from "./hatalar.js";

export type Kokler = {
  depo: string;
  isler: string;
  kuyruk: string;
  inceleme: string;
  kesif: string;
  islenen: string;
  izin?: string;
  marka?: string;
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
export const EEL_KANAL_GORELI = "kanallar/easter-egg-lab";
export const EEL_TASIMA_BILDIRIMI = `${EEL_KANAL_GORELI}/.tasima.json`;

const EEL_KOKLERI = {
  isler: { ad: "isler", ortam: "MOTOR_ISLER" },
  kuyruk: { ad: "kuyruk", ortam: "MOTOR_KUYRUK" },
  inceleme: { ad: "inceleme", ortam: "MOTOR_INCELEME" },
  kesif: { ad: "kesif", ortam: "MOTOR_KESIF" },
  islenen: { ad: "islenen.jsonl", ortam: "MOTOR_ISLENEN" },
  izin: { ad: "izin", ortam: "MOTOR_IZIN" },
  marka: { ad: "marka", ortam: "MOTOR_MARKA" },
} as const;
type EelKokAdi = keyof typeof EEL_KOKLERI;
const EEL_KOK_ADLARI = Object.keys(EEL_KOKLERI) as EelKokAdi[];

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

function eelYolu(depo: string, ad: EelKokAdi): string {
  return path.join(depo, EEL_KANAL_GORELI, EEL_KOKLERI[ad].ad);
}

export function izinKoku(k: Pick<Kokler, "depo" | "izin">): string {
  return k.izin ?? eelYolu(k.depo, "izin");
}

export function markaKoku(k: Pick<Kokler, "depo" | "marka">): string {
  return k.marka ?? eelYolu(k.depo, "marka");
}

export function kokleriCoz(env: Ortam): Required<Kokler> {
  const depo = path.resolve(ayarli(env, "MOTOR_DEPO") ?? GERCEK_DEPO);
  const coz = (ad: EelKokAdi): string => path.resolve(ayarli(env, EEL_KOKLERI[ad].ortam) ?? eelYolu(depo, ad));
  const k = {
    depo,
    isler: coz("isler"),
    kuyruk: coz("kuyruk"),
    inceleme: coz("inceleme"),
    kesif: coz("kesif"),
    islenen: coz("islenen"),
    izin: coz("izin"),
    marka: coz("marka"),
  };
  if (env.ARAYUZ_TEST === "1") {
    const gercek = gercekYol(GERCEK_DEPO);
    for (const ad of EEL_KOK_ADLARI) {
      if (icinde(gercekYol(k[ad]), gercek)) {
        throw new Error(`test kipinde kök depo içinde: ${ad}`);
      }
    }
  }
  return k;
}

function eelVerisiVarMi(kok: string, ad: Exclude<EelKokAdi, "marka">): boolean {
  const st = fs.lstatSync(kok, { throwIfNoEntry: false });
  if (st === undefined) return false;
  if (ad === "islenen") return !(st.isFile() && st.size === 0);
  if (!st.isDirectory()) return true;
  if (ad === "izin") return fs.lstatSync(path.join(kok, "izinler.jsonl"), { throwIfNoEntry: false }) !== undefined;
  return fs.readdirSync(kok, { withFileTypes: true }).some((girdi) =>
    ad !== "kuyruk" || girdi.name !== "ONAY.md" || !girdi.isFile());
}

function eelYerlesimHatasi(depo: string, ileti: string): Error {
  const ek = depo === GERCEK_DEPO ? "" : `\nDenetlenen depo (MOTOR_DEPO): ${depo}`;
  return new Error(`${ileti}${ek}`);
}

function tasimaBildiriminiDogrula(depo: string): void {
  const bildirim = duzDosyaOku(path.join(depo, EEL_TASIMA_BILDIRIMI));
  if (bildirim.tur === "yok") return;
  if (bildirim.tur !== "dosya") throw eelYerlesimHatasi(depo, "EEL taşıma bildirimi okunamadı");
  let durum: unknown;
  try {
    durum = JSON.parse(bildirim.bytes.toString("utf8"))?.durum;
  } catch {
    throw eelYerlesimHatasi(depo, "EEL taşıma bildirimi okunamadı");
  }
  if (durum !== "tamamlandı") throw eelYerlesimHatasi(depo, "EEL taşıması yarım kaldı; python3 bin/eel_tasi.py --geri");
}

/** Açılışta çalışma verisini tek konuma zorlar. Her MOTOR_* ayarı yalnız kendi kökünü kapsamdan çıkarır. */
export function eelYerlesiminiDogrula(k: Required<Kokler>, env: Ortam): void {
  const varsayilanlar = EEL_KOK_ADLARI.filter((ad) => ad !== "marka")
    .filter((ad) => ayarli(env, EEL_KOKLERI[ad].ortam) === undefined);
  if (varsayilanlar.length > 0 || ayarli(env, EEL_KOKLERI.marka.ortam) === undefined) {
    for (const ust of [path.dirname(EEL_KANAL_GORELI), EEL_KANAL_GORELI]) {
      const st = fs.lstatSync(path.join(k.depo, ust), { throwIfNoEntry: false });
      if (st === undefined) break;
      if (!st.isDirectory()) throw eelYerlesimHatasi(k.depo, `EEL kökü sembolik bağ ya da dizin olmayan bir girdi içeriyor: ${ust}`);
    }
  }
  if (varsayilanlar.length === 0) return;
  tasimaBildiriminiDogrula(k.depo);
  const eski = varsayilanlar.some((ad) => eelVerisiVarMi(path.join(k.depo, EEL_KOKLERI[ad].ad), ad));
  if (!eski) return;
  const yeni = varsayilanlar.some((ad) => eelVerisiVarMi(k[ad], ad));
  if (yeni) throw eelYerlesimHatasi(k.depo, "EEL verisi iki konumda; eski ve yeni kökü elle karşılaştır, sonra bin/eel_tasi.py --kuru");
  throw eelYerlesimHatasi(k.depo, "EEL verisi eski konumda; önce python3 bin/eel_tasi.py --kuru, sonra --uygula");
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
  const kokler = { ...k, izin: izinKoku(k), marka: markaKoku(k) };
  for (const ad of EEL_KOK_ADLARI) o[EEL_KOKLERI[ad].ortam] = path.resolve(kokler[ad]);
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
