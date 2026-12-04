import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { cocukBaslat } from "./cocuk.js";

export const SANDBOX_EXEC = "/usr/bin/sandbox-exec";

/** Görev 1: CLI ev dizininden hiçbir ek yol okumuyor. */
export const EV_OKUNUR: readonly string[] = [];
/** Görev 1: CLI ek bir program çalıştırmıyor. */
export const CLI_EK_CALISTIRILABILIR: readonly string[] = [];

/** Ev altında her zaman okuma ve yazma kapalı olan yollar (ev'e göreli). */
export const EV_SERT_YASAKLAR: readonly string[] = [
  ".zsh_history", ".zsh_sessions", ".bash_history", ".bash_sessions", ".sh_history", ".python_history",
  ".node_repl_history", ".lesshst", ".psql_history", ".mysql_history", ".ssh", ".aws", ".gnupg", ".netrc",
  ".config/gh", ".docker", ".kube", ".npmrc",
  "Library/Application Support/Google", "Library/Application Support/BraveSoftware",
  "Library/Application Support/Firefox", "Library/Application Support/Arc",
  "Library/Application Support/Microsoft Edge", "Library/Application Support/com.operasoftware.Opera",
  "Library/Application Support/Chromium", "Library/Application Support/Vivaldi",
  "Library/Safari", "Library/Cookies", "Library/Containers/com.apple.Safari",
  "Library/Mail", "Library/Messages", "Library/Group Containers",
];

/** SBPL dizge değişmezi; denetim karakteri reddedilir. */
export function sbplDizge(s: string): string {
  if (/[\x00-\x1f\x7f]/.test(s)) throw new Error("profil: yolda denetim karakteri");
  return '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

/** Sembolik bağları çözer (/tmp -> /private/tmp); yol yoksa en yakın var olan ata + kalan bileşenler. */
export function ataylaGercekYol(p: string): string {
  let cur = resolve(p);
  const kalan: string[] = [];
  while (!existsSync(cur)) {
    kalan.unshift(basename(cur));
    const ust = dirname(cur);
    if (ust === cur) break;
    cur = ust;
  }
  return join(realpathSync(cur), ...kalan);
}

export type ProfilGirdisi = {
  ev: string;
  cwd: string;
  tmp: string;
  ajanEvi: string;
  okunur: string[];
  yazilir: string[];
  yazmaYasak: string[];
  korunanKokler: string[];
  calistirilabilir: string[];
};

export function profilUret(g: ProfilGirdisi): string {
  const gy = ataylaGercekYol;
  const alt = (p: string) => `(subpath ${sbplDizge(gy(p))})`;
  const tam = (p: string) => `(literal ${sbplDizge(gy(p))})`;
  const ev = gy(g.ev);
  const cwd = gy(g.cwd);
  const tmp = gy(g.tmp);
  const ajanEvi = gy(g.ajanEvi);
  const okunur = g.okunur.map(gy);
  const yazilir = g.yazilir.map(gy);
  const yazmaYasak = g.yazmaYasak.map(gy);
  const korunan = g.korunanKokler.map(gy);
  const calistirilabilir = g.calistirilabilir.map(gy);
  const evOkunur = EV_OKUNUR.map((p) => join(ev, p));
  const okumaKokleri = [...evOkunur, cwd, tmp, ajanEvi, ...okunur, ...yazilir];

  const s: string[] = [];
  const e = (x: string) => s.push(x);

  e("(version 1)");
  e("(allow default)");

  // 1 ağ: yerel dinleyici ve yerel soketler kapalı, dış ağ açık
  e('(deny network-outbound (remote ip "localhost:*"))');
  e('(deny network-bind (local ip "localhost:*"))');
  e('(deny network-outbound (remote unix-socket (subpath "/private/tmp")))');
  e('(deny network-outbound (remote unix-socket (subpath "/private/var/run/docker.sock")))');
  e('(deny network-outbound (remote unix-socket (path-regex #"/(docker|ssh-agent|agent)[^/]*\\.sock$")))');

  // 2 süreç
  e("(deny signal)");
  e("(allow signal (target self))");
  e("(allow signal (target same-sandbox))");
  e("(deny process-info* (target others))");
  e("(allow process-info* (target self))");
  e("(allow process-info* (target same-sandbox))");
  e('(deny mach-lookup (global-name "com.apple.pasteboard.1") (global-name "com.apple.coreservices.appleevents"))');

  // 3 exec: yalnız listedekiler
  e("(deny process-exec*)");
  for (const x of calistirilabilir) e(`(allow process-exec* ${tam(x)})`);

  // 4 okuma-
  e(`(deny file-read* ${alt(ev)})`);
  e('(deny file-read* (subpath "/private/tmp"))');
  e('(deny file-read* (subpath "/private/var/folders"))');
  e('(deny file-read* (subpath "/Volumes"))');
  for (const k of korunan) e(`(deny file-read* ${alt(k)})`);

  // 5 okuma+
  for (const p of okumaKokleri) e(`(allow file-read* ${alt(p)})`);
  for (const x of calistirilabilir) e(`(allow file-read* ${tam(x)})`);
  e(`(allow file-read-metadata ${tam(ev)})`);
  e(`(allow file-read-metadata ${tam(dirname(ev))})`);
  // Görev 1: Grep `path` iş dizini stat'ında EPERM verdi; okunan köklerin tüm ataları için metadata.
  const atalar = new Set<string>();
  // Görev 1'de CLI ikilisi okunur köktü: üretim profili doğrulanan profilin üst kümesi olsun diye ikilinin ataları da dahil.
  for (const p of [...okumaKokleri, ...calistirilabilir]) {
    for (let d = dirname(p); d !== "/" && d !== dirname(d); d = dirname(d)) atalar.add(d);
  }
  for (const d of atalar) e(`(allow file-read-metadata ${tam(d)})`);

  // 6 yazma
  e("(deny file-write*)");
  for (const p of [cwd, tmp, ajanEvi, ...yazilir]) e(`(allow file-write* ${alt(p)})`);
  e('(allow file-write* (literal "/dev/null") (literal "/dev/dtracehelper") (literal "/dev/zero"))');

  // 7 yazma yasakları. Yazılabilir kök dizinlerin kendisi (düğüm) değiştirilemez: `subpath` kuralı düğümü de kapsar;
  // yeniden adlandırma/silme/bağla değiştirme sonraki koşuda gerçek yolu başka yere çevirirdi. İçerik serbest kalır.
  for (const p of [cwd, tmp, ajanEvi, ...yazilir]) e(`(deny file-write* ${tam(p)})`);
  for (const p of yazmaYasak) e(`(deny file-write* ${tam(p)})`);

  // 8 sert yasaklar (hepsini ezer)
  for (const yol of EV_SERT_YASAKLAR) e(`(deny file-read* file-write* ${alt(join(ev, yol))})`);
  e('(deny file-read* file-write* (literal "/dev/tty") (literal "/dev/console") (regex #"^/dev/tty"))');
  e('(deny file-read* file-write* (regex #"^/dev/pty"))');
  e(`(deny file-read* file-write* ${alt(join(ev, ".claude"))})`);
  e(`(deny file-read* file-write* ${tam(join(ev, ".claude.json"))})`);
  return s.join("\n") + "\n";
}

export function kumHavuzundaBaslat(
  profil: string,
  komut: string,
  argv: string[],
  s: { cwd: string; env: Record<string, string> },
  sandboxYolu = SANDBOX_EXEC,
): ChildProcessWithoutNullStreams {
  if (!existsSync(sandboxYolu)) throw new Error("sandbox-exec bulunamadı");
  return cocukBaslat(sandboxYolu, ["-p", profil, komut, ...argv], {
    cwd: s.cwd,
    env: s.env,
    detached: true,
  }, ["pipe", "pipe", "pipe"]);
}

export function grupYasiyor(pgid: number): boolean {
  try {
    process.kill(-pgid, 0);
    return true;
  } catch (h) {
    return (h as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

function sinyalGonder(pgid: number, sinyal: NodeJS.Signals): void {
  try {
    process.kill(-pgid, sinyal);
  } catch {
    /* grup zaten yok ya da izin yok; yoklama sonucu belirler */
  }
}

async function bekleBos(pgid: number, ms: number, aralikMs: number): Promise<boolean> {
  const son = Date.now() + ms;
  for (;;) {
    if (!grupYasiyor(pgid)) return true;
    if (Date.now() >= son) return false;
    await new Promise((r) => setTimeout(r, aralikMs));
  }
}

/** SIGTERM, süre dolunca SIGKILL; true = grup boşaldı. */
export async function grubuSonlandir(
  pgid: number,
  o: { terimMs?: number; azamiMs?: number; aralikMs?: number } = {},
): Promise<boolean> {
  const terimMs = o.terimMs ?? 2000;
  const azamiMs = o.azamiMs ?? 5000;
  const aralikMs = o.aralikMs ?? 50;
  if (!grupYasiyor(pgid)) return true;
  sinyalGonder(pgid, "SIGTERM");
  if (await bekleBos(pgid, terimMs, aralikMs)) return true;
  sinyalGonder(pgid, "SIGKILL");
  return bekleBos(pgid, azamiMs, aralikMs);
}

export type AjanOrtamGirdisi = { ev: string; tmp: string; yapilandirma: string; jeton: string; kullanici: string };

export function ajanOrtami(g: AjanOrtamGirdisi): Record<string, string> {
  const env: Record<string, string> = {
    PATH: "/usr/bin:/bin",
    HOME: g.ev,
    TMPDIR: g.tmp,
    CLAUDE_CODE_TMPDIR: g.tmp,
    CLAUDE_TMPDIR: g.tmp,
    CLAUDE_CONFIG_DIR: g.yapilandirma,
    LANG: "en_US.UTF-8",
    USER: g.kullanici,
    LOGNAME: g.kullanici,
    CLAUDE_CODE_OAUTH_TOKEN: g.jeton,
    DISABLE_AUTOUPDATER: "1",
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
  };
  ortamiDenetle(env);
  return env;
}

export function sdkOrtaminiSuz(
  sdk: Record<string, string | undefined>,
  temel: Record<string, string>,
): Record<string, string> {
  const env: Record<string, string> = { ...temel };
  for (const [k, v] of Object.entries(sdk)) {
    if (v === undefined) continue;
    if (k === "CLAUDE_CODE_ENTRYPOINT" || k.startsWith("CLAUDE_AGENT_SDK_")) env[k] = v;
  }
  ortamiDenetle(env);
  return env;
}

const YASAK_AD = new Set(["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "GH_TOKEN", "GITHUB_TOKEN", "STUDYO_SIR_FD"]);
const YASAK_ONEK = ["CARTESIA", "AWS_", "BUN_"];

export function ortamiDenetle(env: Record<string, string>): void {
  for (const ad of Object.keys(env)) {
    const b = ad.toUpperCase();
    if (YASAK_AD.has(b) || YASAK_ONEK.some((o) => b.startsWith(o))) {
      throw new Error(`ajan ortamında yasak anahtar: ${ad}`);
    }
  }
}
