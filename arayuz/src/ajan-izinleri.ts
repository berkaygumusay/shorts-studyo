// Gerçek ajanın PreToolUse kararı (birinci güvenlik katmanı; ikincisi Seatbelt kum havuzu). Saf: ağ ve disk yazımı yok.
import { isAbsolute, join, resolve, sep } from "node:path";
import { isIP } from "node:net";
import type { AjanAsamasi } from "./ajan.js";
import { ataylaGercekYol } from "./kum-havuzu.js";

const OKUMA = ["Read", "Glob", "Grep"] as const;
const WEB = ["WebSearch", "WebFetch"] as const;

/** Aşamaya göre izinli araçlar; hiçbir aşamada yazma, kabuk ya da alt ajan aracı yok. */
export const ASAMA_ARACLARI: Record<AjanAsamasi, readonly string[]> = {
  tur: [...WEB],
  konu: [...WEB],
  metin: [...OKUMA, ...WEB],
  metin_duzelt: [...OKUMA, ...WEB],
  metin_denetle: [...OKUMA, ...WEB],
  kurgu: [...OKUMA],
  kurgu_duzelt: [...OKUMA],
  kurgu_bak: [...OKUMA],
  yayin_oner: [],
  bid_oner: [...WEB],
  bid_arastirma: [...WEB],
  bid_seri: [],
};

/** `disallowedTools` = bunlardan aşamanınkiler dışı. */
export const TUM_ARACLAR: readonly string[] = [
  "Bash", "BashOutput", "KillShell", "Monitor", "Task", "Agent", "NotebookEdit", "Read", "Glob", "Grep", "Write", "Edit", "MultiEdit",
  "WebSearch", "WebFetch", "TodoWrite", "ExitPlanMode", "Skill", "SlashCommand", "ListMcpResourcesTool", "ReadMcpResourceTool",
];

/** Aşamanın okuyabileceği mutlak yollar; iş dizininin kendisi hiçbir zaman kök değildir. */
export function okunurYollar(asama: AjanAsamasi, isDizini: string | null, o: { kontrolDahil: boolean }): string[] {
  if (isDizini === null || !ASAMA_ARACLARI[asama].includes("Read")) return [];
  const j = (...p: string[]): string => join(isDizini, ...p);
  const metin = [j("is.json"), j("kaynaklar.json"), j("dokum"), j("kare")];
  switch (asama) {
    case "kurgu":
      return [...metin, j("taslak"), j("zaman", "anlatim.json")];
    case "kurgu_duzelt":
      return [...metin, j("taslak"), j("zaman", "anlatim.json"), ...(o.kontrolDahil ? [j("kontrol")] : [])];
    case "kurgu_bak":
      return [...metin, j("taslak"), j("zaman", "anlatim.json"), j("kontrol")];
    default:
      return metin;
  }
}

export type IzinBaglami = { araclar: readonly string[]; okunur: string[]; cwd: string };
export type Karar = { izin: true } | { izin: false; neden: string };
export const RET_NEDENI = "izin dışı yol ya da adres";

const RET: Karar = { izin: false, neden: RET_NEDENI };
const IZIN: Karar = { izin: true };

function icinde(yol: string, kok: string): boolean {
  return yol === kok || yol.startsWith(kok.endsWith(sep) ? kok : kok + sep);
}

/** CLI yol genişletici girdiyi kırpar ve `~` açar; karar ham dizgiden verildiği için ikisi de reddedilir. */
function belirsizGirdi(g: string): boolean {
  return g !== g.trim() || g.startsWith("~");
}

function yolIzinli(b: IzinBaglami, ham: unknown): boolean {
  if (typeof ham !== "string" || ham === "" || ham.includes("\0") || belirsizGirdi(ham)) return false;
  try {
    const gercek = ataylaGercekYol(isAbsolute(ham) ? ham : resolve(b.cwd, ham));
    return [...b.okunur, b.cwd].some((k) => icinde(gercek, k));
  } catch {
    return false;
  }
}

/** `--json-schema` sonucunu CLI bu adlı araç çağrısıyla döndürür; her aşamada izinlidir (tam ad eşleşmesi). */
export const YAPILANDIRILMIS_CIKTI_ARACI = "StructuredOutput";

/** Desen `{a,b}` alternatiflerine bölünerek her parça ayrı denetlenir: mutlak yol, `~`, kırpılacak boşluk ya da `..` bileşeni ret. */
function desenGuvenli(d: unknown): boolean {
  if (typeof d !== "string" || belirsizGirdi(d)) return false;
  return d.split(/[{},]/).every((p) => !belirsizGirdi(p) && !isAbsolute(p) && !p.split(/[\\/]/).includes(".."));
}

const OLAY_SABITLERI = new Set(["ajan çalışıyor", "ajan izin dışı bir yolu denedi"]);
const OLAY_ARAC_ONEKI = "ajan aracı: ";

/** Ajanın `olay` iletisini olay günlüğüne geçirmeden önce süzer: yalnız sabit satırlar ve bilinen araç adı geçer; başka her şey sabit canlılık satırına döner. */
export function ajanOlayIletisi(m: unknown): string {
  if (typeof m !== "string") return "ajan çalışıyor";
  if (OLAY_SABITLERI.has(m)) return m;
  if (m.startsWith(OLAY_ARAC_ONEKI)) {
    const ad = m.slice(OLAY_ARAC_ONEKI.length);
    if (ad === "?" || ad === YAPILANDIRILMIS_CIKTI_ARACI || TUM_ARACLAR.includes(ad)) return m;
  }
  return "ajan çalışıyor";
}

const RET_SATIRI = "ajan izin dışı bir yolu denedi";
const OLAY_ARALIK_MS = 5000;

/** Ajanın `olay` geri çağrısını süzer: etkinlik satırları ve ret satırı ayrı sınırlayıcıdır (araç satırının hemen ardından gelen ret kaybolmaz); her biri koşu başına 5 sn'de en çok bir kez. İleti `ajanOlayIletisi` ile süzülür. */
export function ajanOlaySuzgeci(saat: () => Date, yaz: (ileti: string) => void): (m: unknown) => void {
  let sonEtkinlik = Number.NEGATIVE_INFINITY;
  let sonRet = Number.NEGATIVE_INFINITY;
  return (m) => {
    const t = saat().getTime();
    const ileti = ajanOlayIletisi(m);
    if (ileti === RET_SATIRI) {
      if (t - sonRet < OLAY_ARALIK_MS) return;
      sonRet = t;
    } else {
      if (t - sonEtkinlik < OLAY_ARALIK_MS) return;
      sonEtkinlik = t;
    }
    yaz(ileti);
  };
}

function alan(girdi: unknown, ad: string): unknown {
  return typeof girdi === "object" && girdi !== null ? (girdi as Record<string, unknown>)[ad] : undefined;
}

export function aracKarari(b: IzinBaglami, arac: string, girdi: unknown): Karar {
  if (arac === YAPILANDIRILMIS_CIKTI_ARACI) return IZIN;
  if (!b.araclar.includes(arac)) return RET;
  if (typeof girdi !== "object" || girdi === null) return RET;
  switch (arac) {
    case "Read":
      return yolIzinli(b, alan(girdi, "file_path")) ? IZIN : RET;
    case "Glob": {
      const yol = alan(girdi, "path") ?? b.cwd;
      return desenGuvenli(alan(girdi, "pattern")) && yolIzinli(b, yol) ? IZIN : RET;
    }
    case "Grep": {
      const yol = alan(girdi, "path") ?? b.cwd;
      const glob = alan(girdi, "glob");
      return (glob === undefined || desenGuvenli(glob)) && yolIzinli(b, yol) ? IZIN : RET;
    }
    case "WebFetch": {
      const url = alan(girdi, "url");
      return typeof url === "string" && webAdresiIzinli(url) ? IZIN : RET;
    }
    case "WebSearch":
      return IZIN;
    default:
      return RET;
  }
}

/** Yalnız genel `https:` adresleri; yerel ad ve her IP değişmezi (WHATWG normalleştirmesi dahil) reddedilir. */
export function webAdresiIzinli(adres: string): boolean {
  let u: URL;
  try {
    u = new URL(adres);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.username !== "" || u.password !== "") return false;
  const h = u.hostname.toLowerCase().replace(/\.+$/, "");
  if (h === "" || h.startsWith("[") || isIP(h) !== 0) return false;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return false;
  return true;
}
