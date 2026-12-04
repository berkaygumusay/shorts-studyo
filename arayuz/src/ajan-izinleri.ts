// Gerçek ajanın PreToolUse kararı (birinci güvenlik katmanı; ikincisi Seatbelt kum havuzu).
import { promises as dns, type LookupAddress, type LookupAllOptions } from "node:dns";
import { isAbsolute, join, resolve, sep } from "node:path";
import { BlockList, isIP } from "node:net";
import type { AjanAsamasi } from "./ajan.js";
import { ataylaGercekYol } from "./kum-havuzu.js";

const OKUMA = ["Read", "Glob", "Grep"] as const;
const WEB = ["WebSearch", "WebFetch"] as const;
const DNS_ZAMAN_ASIMI_MS = 2000;
const ENGELLI_IPV4 = new BlockList();
for (const [adres, onek] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.168.0.0", 16], ["224.0.0.0", 4], ["255.255.255.255", 32],
] as const) ENGELLI_IPV4.addSubnet(adres, onek);
const ENGELLI_IPV6 = new BlockList();
for (const [adres, onek] of [
  ["::", 128], ["::1", 128], ["::ffff:0:0", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
] as const) ENGELLI_IPV6.addSubnet(adres, onek, "ipv6");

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
  bid_stil: [],
  bid_sahne: [],
  bid_metin: [],
  pa_arastirma: [...WEB],
  pa_stil: [],
  pa_metin: [],
  pa_sahne: [],
  pa_yayin: [],
  pa_dogrula: [...WEB],
};

/** `disallowedTools` = bunlardan aşamanınkiler dışı. */
export const TUM_ARACLAR: readonly string[] = [
  "Bash", "BashOutput", "KillShell", "Monitor", "Task", "Agent", "NotebookEdit", "Read", "Glob", "Grep", "Write", "Edit", "MultiEdit",
  "WebSearch", "WebFetch", "TodoWrite", "ExitPlanMode", "Skill", "SlashCommand", "ListMcpResourcesTool", "ReadMcpResourceTool",
];

/** Aşamanın okuyabileceği mutlak yollar; iş dizininin kendisi hiçbir zaman kök değildir. */
export type SahneOkuma = { stilDizini: string; anlatimVar: boolean };

export function okunurYollar(asama: AjanAsamasi, isDizini: string | null, o: { kontrolDahil: boolean; sahne?: SahneOkuma }): string[] {
  if (isDizini === null) return [];
  const j = (...p: string[]): string => join(isDizini, ...p);
  if (asama === "bid_stil") return [j("research", "facts.json"), j("script", "kanal.json")];
  if (asama === "bid_metin") return [j("research", "facts.json"), j("stil", "secim.json"), j("script", "kanal.json")];
  if (asama === "bid_sahne") return [
    j("research", "facts.json"), j("stil", "secim.json"), j("stil", "oneriler.json"),
    ...(o.sahne?.anlatimVar ? [j("script", "narration.json")] : []), j("script", "kanal.json"),
    j("src", "sahne.js"), j("src", "kapak.js"), j("src", "sahne-ana.js"),
    ...(o.sahne ? [o.sahne.stilDizini] : []),
  ];
  if (!ASAMA_ARACLARI[asama].includes("Read")) return [];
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
type DnsCoz = (host: string, secenekler: LookupAllOptions) => Promise<LookupAddress[]>;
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

export function aracKarari(b: IzinBaglami, arac: string, girdi: unknown, coz?: DnsCoz): Karar | Promise<Karar> {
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
      return typeof url === "string" ? webAdresiIzinli(url, coz).then((izinli) => izinli ? IZIN : RET) : RET;
    }
    case "WebSearch":
      return IZIN;
    default:
      return RET;
  }
}

function genelAdres({ address, family }: LookupAddress): boolean {
  if (family !== isIP(address)) return false;
  if (family === 4) return !ENGELLI_IPV4.check(address);
  return family === 6 && !address.includes("%") && !ENGELLI_IPV6.check(address, "ipv6");
}

/** Ağ kullanmadan HTTPS, kimlik bilgisi ve ana makine adını denetler. */
export function webAdresiAyristir(adres: string): URL | null {
  const u = URL.parse(adres);
  if (u === null || u.protocol !== "https:" || u.username !== "" || u.password !== "") return null;
  const h = u.hostname.toLowerCase().replace(/\.+$/, "");
  if (h === "" || h.startsWith("[") || isIP(h) !== 0) return null;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return null;
  return u;
}

/** WebFetch yalnız DNS yanıtındaki bütün adresler genelse izin alır. */
export async function webAdresiIzinli(adres: string, coz: DnsCoz = dns.lookup): Promise<boolean> {
  const u = webAdresiAyristir(adres);
  if (u === null) return false;
  let zamanlayici: ReturnType<typeof setTimeout> | undefined;
  try {
    const adresler = await Promise.race([
      coz(u.hostname, { all: true }),
      new Promise<LookupAddress[]>((tamam) => { zamanlayici = setTimeout(() => tamam([]), DNS_ZAMAN_ASIMI_MS); }),
    ]);
    return adresler.length > 0 && adresler.every(genelAdres);
  } catch {
    return false;
  } finally {
    clearTimeout(zamanlayici);
  }
}
