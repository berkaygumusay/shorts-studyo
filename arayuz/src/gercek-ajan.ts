// Gerçek ajan: Claude Agent SDK + Seatbelt kum havuzu + süreç grubu kapanışı.
// Ajan çıktısı, stderr ve SDK hata metni hiçbir iletiye girmez; jeton yalnız ajan sürecinin ortamındadır.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { query, type HookCallback, type Options, type SDKMessage, type SDKResultMessage } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import type { Ajan, AjanAsamasi, AjanIstegi, AjanSinirlari, AjanSonucu } from "./ajan.js";
import { ASAMA_ARACLARI, RET_NEDENI, TUM_ARACLAR, YAPILANDIRILMIS_CIKTI_ARACI, aracKarari } from "./ajan-izinleri.js";
import type { AjanModelleri } from "./ajan-modelleri.js";
import { AjanCiktiHatasi, AjanGirisHatasi, AjanKactiHatasi, AjanOturumYokHatasi, AjanSinirHatasi } from "./hatalar.js";
import {
  CLI_EK_CALISTIRILABILIR,
  ajanOrtami,
  ataylaGercekYol,
  grubuSonlandir,
  grupYasiyor,
  kumHavuzundaBaslat,
  ortamiDenetle,
  profilUret,
  sdkOrtaminiSuz,
} from "./kum-havuzu.js";

export type Sorgu = (p: { prompt: string; options: Options }) => AsyncIterable<SDKMessage>;

/** CLI `--json-schema` üst düzey `$schema` anahtarını reddeder (Görev 1). */
export function ciktiSemasi(sema: z.ZodType): Record<string, unknown> {
  const { $schema: _atla, ...kalan } = z.toJSONSchema(sema, { unrepresentable: "any" }) as Record<string, unknown>;
  void _atla;
  return kalan;
}

export type GercekAjanBagimliliklari = {
  cliYolu: string;
  jeton: string;
  ajanEvi: string;
  istemDizini: string;
  sinirlar: AjanSinirlari;
  modeller: Pick<AjanModelleri, "coz">;
  kilitle: (neden: string) => void;
  korunanKokler: string[];
  ev?: string;
  geciciKok?: string;
  sorgu?: Sorgu;
  /** Yalnız testler. */
  ekCalistirilabilir?: string[];
  sonlandirma?: { terimMs: number; azamiMs: number };
  /** Yalnız testler. */
  sonlandir?: (pgid: number) => Promise<boolean>;
};

function iptalHatasi(): Error {
  const h = new Error("istek iptal edildi");
  h.name = "AbortError";
  return h;
}

/** CLI 2.1.330: `--resume <kimlik>` yoksa "No conversation found with session ID: <kimlik>" yazıp çıkar. */
const OTURUM_YOK = "No conversation found with session ID";
const oturumYokMu = (m: string): boolean => m.includes(OTURUM_YOK);

export function sonucuCevir<T>(
  asama: AjanAsamasi,
  sonuc: SDKResultMessage | undefined,
  sema: z.ZodType<T>,
  sureDoldu: boolean,
  oturumVardi = false,
): AjanSonucu<T> {
  if (sureDoldu) throw new AjanSinirHatasi(asama, "sure");
  if (sonuc === undefined) throw new AjanCiktiHatasi(asama, "ajan sonuç vermedi");
  // Geçerli yapılandırılmış çıktı varken `result` metni (ajan denetimli) giriş hatası sayılmaz.
  const cikti = sonuc.subtype === "success" && !sonuc.is_error && sonuc.structured_output !== undefined;
  if (!cikti) {
    const metin = sonuc.subtype === "success" ? String(sonuc.result ?? "") : (sonuc.errors ?? []).map(String).join("\n");
    if (metin.includes("Not logged in") || metin.includes("/login")) throw new AjanGirisHatasi();
    if (oturumVardi && oturumYokMu(metin)) throw new AjanOturumYokHatasi();
  }
  switch (sonuc.subtype) {
    case "error_max_turns":
      throw new AjanSinirHatasi(asama, "tur");
    case "error_max_budget_usd":
      throw new AjanSinirHatasi(asama, "butce");
    case "error_during_execution":
    case "error_max_structured_output_retries":
      throw new AjanCiktiHatasi(asama, "ajan çıktı üretemedi");
    case "success":
      break;
  }
  if (sonuc.is_error) throw new AjanCiktiHatasi(asama, "ajan hata ile bitti");
  if (sonuc.structured_output === undefined) throw new AjanCiktiHatasi(asama, "yapılandırılmış çıktı yok");
  const r = sema.safeParse(sonuc.structured_output);
  if (!r.success) {
    const ayrinti = r.error.issues.map((s) => `${s.path.map(String).join(".")}: ${s.message}`).join("; ");
    throw new AjanCiktiHatasi(asama, ayrinti);
  }
  return { cikti: r.data, oturum: sonuc.session_id };
}

export const CALISAN_AJAN_DOSYASI = "calisan-ajan.json";

/**
 * Önceki sunucu çökerse ya da zorla kapanırsa ajan süreç grubu yaşıyor olabilir: kayıtlı grup hâlâ CLI ise
 * (`ps` komut satırı `cliYolu` içerir) SIGKILL ile öldürülür; kayıt her durumda silinir. En iyi çaba, hata fırlatmaz.
 */
export function artikAjaniTemizle(o: {
  ajanEvi: string;
  yasiyor?: (pgid: number) => boolean;
  komutOku?: (pgid: number) => string | null;
  oldur?: (pgid: number) => void;
}): { oldurulen: number | null } {
  const dosya = join(o.ajanEvi, CALISAN_AJAN_DOSYASI);
  const yasiyor = o.yasiyor ?? grupYasiyor;
  const komutOku =
    o.komutOku ??
    ((pgid: number): string | null => {
      try {
        return execFileSync("/bin/ps", ["-o", "command=", "-p", String(pgid)], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 });
      } catch {
        return null;
      }
    });
  const oldur =
    o.oldur ??
    ((pgid: number): void => {
      process.kill(-pgid, "SIGKILL");
    });
  let oldurulen: number | null = null;
  try {
    const ham = JSON.parse(readFileSync(dosya, "utf8")) as { pgid?: unknown; cliYolu?: unknown };
    const { pgid, cliYolu } = ham;
    if (typeof pgid === "number" && Number.isInteger(pgid) && pgid > 1 && typeof cliYolu === "string" && cliYolu !== "" && yasiyor(pgid)) {
      const komut = komutOku(pgid);
      if (komut !== null && komut.includes(cliYolu)) {
        try {
          oldur(pgid);
          oldurulen = pgid;
        } catch {
          /* grup bu arada bitti ya da izin yok */
        }
      }
    }
  } catch {
    /* dosya yok ya da bozuk */
  }
  try {
    rmSync(dosya, { force: true });
  } catch {
    /* silinemedi */
  }
  return { oldurulen };
}

function dizinMi(yol: string): boolean {
  try {
    return statSync(yol).isDirectory();
  } catch {
    return false;
  }
}

export class GercekAjan implements Ajan {
  constructor(private readonly b: GercekAjanBagimliliklari) {}

  async calistir<T>(i: AjanIstegi<T>): Promise<AjanSonucu<T>> {
    const b = this.b;
    if (i.sinyal.aborted) throw iptalHatasi();
    let istem: string;
    try {
      istem = readFileSync(join(b.istemDizini, `${i.asama}.md`), "utf8");
    } catch {
      throw new Error(`istem okunamadı: ${i.asama}`);
    }
    const model = b.modeller.coz(i.asama);
    const sinir = b.sinirlar[i.asama];
    const ev = b.ev ?? os.homedir();

    const kok = mkdtempSync(join(b.geciciKok ?? os.tmpdir(), "shorts-ajan-"));
    const pgidler: number[] = [];
    let zamanlayici: NodeJS.Timeout | undefined;
    let iptalDinleyici: (() => void) | undefined;
    const ac = new AbortController();
    let sureDoldu = false;
    try {
      const cwd = join(kok, "cwd");
      const tmp = join(kok, "tmp");
      mkdirSync(cwd, { recursive: true });
      mkdirSync(tmp, { recursive: true });
      mkdirSync(join(b.ajanEvi, "claude"), { recursive: true, mode: 0o700 });

      const profil = profilUret({
        ev, cwd, tmp, ajanEvi: b.ajanEvi, okunur: i.okunur, yazilir: [], yazmaYasak: [], korunanKokler: b.korunanKokler,
        calistirilabilir: [b.cliYolu, ...CLI_EK_CALISTIRILABILIR, ...(b.ekCalistirilabilir ?? [])],
      });
      const temelOrtam = ajanOrtami({ ev: b.ajanEvi, tmp, yapilandirma: join(b.ajanEvi, "claude"), jeton: b.jeton, kullanici: os.userInfo().username });

      const araclar = ASAMA_ARACLARI[i.asama];
      const gercekOkunur = i.okunur.map(ataylaGercekYol);
      const gercekCwd = ataylaGercekYol(cwd);
      const RET = { hookSpecificOutput: { hookEventName: "PreToolUse" as const, permissionDecision: "deny" as const, permissionDecisionReason: RET_NEDENI } };
      const olayGonder = (m: string): void => {
        try {
          i.olay(m);
        } catch {
          /* olay günlüğü kancayı düşüremez */
        }
      };
      const kanca: HookCallback = async (girdi) => {
        try {
          if (girdi.hook_event_name !== "PreToolUse") return RET;
          const k = aracKarari({ araclar, okunur: gercekOkunur, cwd: gercekCwd }, girdi.tool_name, girdi.tool_input);
          if (k.izin) return {};
          olayGonder("ajan izin dışı bir yolu denedi");
          return RET;
        } catch {
          olayGonder("ajan izin dışı bir yolu denedi");
          return RET;
        }
      };

      let sonStderr = "";
      const options: Options = {
        abortController: ac,
        additionalDirectories: gercekOkunur.filter(dizinMi),
        allowedTools: [...araclar],
        cwd,
        disallowedTools: TUM_ARACLAR.filter((a) => !araclar.includes(a)),
        tools: [...araclar],
        env: temelOrtam,
        maxTurns: sinir.azami_tur,
        maxBudgetUsd: sinir.butce_usd,
        mcpServers: {},
        strictMcpConfig: true,
        model,
        outputFormat: { type: "json_schema", schema: ciktiSemasi(i.sema) },
        pathToClaudeCodeExecutable: b.cliYolu,
        permissionMode: "dontAsk",
        settingSources: [],
        systemPrompt: istem,
        ...(i.oturum !== null ? { resume: i.oturum } : {}),
        hooks: { PreToolUse: [{ hooks: [kanca], onFailure: "block" }] },
        stderr: (d: string) => {
          // Yalnız bellekte son 4 KiB; hiçbir yere yazılmaz ve iletiye girmez.
          sonStderr = (sonStderr + d).slice(-4096);
        },
        spawnClaudeCodeProcess: (o) => {
          if (o.command !== b.cliYolu) throw new Error("ajan komutu beklenmedik");
          ortamiDenetle(Object.fromEntries(Object.entries(o.env).filter((e): e is [string, string] => e[1] !== undefined)));
          const surec = kumHavuzundaBaslat(profil, b.cliYolu, o.args, { cwd, env: sdkOrtaminiSuz(o.env, temelOrtam) });
          if (surec.pid !== undefined) {
            pgidler.push(surec.pid);
            try {
              // Sunucu çökerse bir sonraki açılış bu kayıttan artık grubu bulur (artikAjaniTemizle).
              writeFileSync(join(b.ajanEvi, CALISAN_AJAN_DOSYASI), JSON.stringify({ pgid: surec.pid, cliYolu: b.cliYolu }), { mode: 0o600 });
            } catch {
              /* kayıt yazılamadı; çalışma etkilenmez */
            }
          }
          return surec;
        },
      };

      zamanlayici = setTimeout(() => {
        sureDoldu = true;
        ac.abort();
      }, sinir.sure_sn * 1000);
      iptalDinleyici = () => ac.abort();
      i.sinyal.addEventListener("abort", iptalDinleyici, { once: true });
      if (i.sinyal.aborted) ac.abort();

      const sorgu = b.sorgu ?? (query as unknown as Sorgu);
      let sonSonuc: SDKResultMessage | undefined;
      let donguHatasi = false;
      let oturumYok = false;
      try {
        for await (const m of sorgu({ prompt: JSON.stringify({ okunur: i.okunur, girdi: i.girdi }), options })) {
          if (m.type === "assistant") {
            for (const blok of m.message.content as { type: string; name?: string }[]) {
              if (blok.type === "tool_use") {
                olayGonder("ajan aracı: " + (blok.name !== undefined && (araclar.includes(blok.name) || blok.name === YAPILANDIRILMIS_CIKTI_ARACI) ? blok.name : "?"));
              }
            }
          } else if (m.type === "result") {
            sonSonuc = m;
          }
        }
      } catch (h) {
        donguHatasi = true;
        // Yalnız denetlenir; metin hiçbir yere aktarılmaz.
        oturumYok = h instanceof Error && oturumYokMu(h.message);
      }
      if (i.sinyal.aborted) throw iptalHatasi();
      if (sureDoldu) throw new AjanSinirHatasi(i.asama, "sure");
      if (donguHatasi && i.oturum !== null && (oturumYok || oturumYokMu(sonStderr))) throw new AjanOturumYokHatasi();
      if (donguHatasi) throw new AjanCiktiHatasi(i.asama, "ajan süreci beklenmedik biçimde bitti");
      return sonucuCevir(i.asama, sonSonuc, i.sema, false, i.oturum !== null);
    } finally {
      if (zamanlayici !== undefined) clearTimeout(zamanlayici);
      if (iptalDinleyici !== undefined) i.sinyal.removeEventListener("abort", iptalDinleyici);
      ac.abort();
      let kacti = false;
      try {
        for (const pgid of pgidler) {
          const bos = await (b.sonlandir ?? ((p: number) => grubuSonlandir(p, b.sonlandirma)))(pgid);
          if (!bos) kacti = true;
        }
      } catch {
        kacti = true;
      }
      // Sıra (Global Constraint): abort → grup sonlandırma → boşalmadıysa kilitle → koşu dizini silinir.
      if (kacti) b.kilitle("ajan süreci sonlanmadı");
      else if (pgidler.length > 0) {
        try {
          rmSync(join(b.ajanEvi, CALISAN_AJAN_DOSYASI), { force: true });
        } catch {
          /* kayıt silinemedi; bir sonraki açılış yine denetler */
        }
      }
      try {
        rmSync(kok, { recursive: true, force: true });
      } catch {
        /* geçici dizin silinemedi; asıl sonucu ezmez */
      }
      if (kacti) {
        // eslint-disable-next-line no-unsafe-finally
        throw new AjanKactiHatasi();
      }
    }
  }
}
