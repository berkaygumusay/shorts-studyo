// Gerçek ajan: Claude Agent SDK + Seatbelt kum havuzu + süreç grubu kapanışı.
// Ajan çıktısı, stderr ve SDK hata metni hiçbir iletiye girmez; jeton yalnız ajan sürecinin ortamındadır.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { query, type HookCallback, type Options, type SDKMessage, type SDKResultMessage } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import type { Ajan, AjanAsamasi, AjanIstegi, AjanSinirlari, AjanSonucu } from "./ajan.js";
import { ASAMA_ARACLARI, RET_NEDENI, TUM_ARACLAR, YAPILANDIRILMIS_CIKTI_ARACI, aracKarari } from "./ajan-izinleri.js";
import type { AjanModelleri } from "./ajan-modelleri.js";
import { AjanCiktiHatasi, AjanGirisHatasi, AjanKactiHatasi, AjanSinirHatasi } from "./hatalar.js";
import {
  CLI_EK_CALISTIRILABILIR,
  ajanOrtami,
  ataylaGercekYol,
  grubuSonlandir,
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

export function sonucuCevir<T>(asama: AjanAsamasi, sonuc: SDKResultMessage | undefined, sema: z.ZodType<T>, sureDoldu: boolean): AjanSonucu<T> {
  if (sureDoldu) throw new AjanSinirHatasi(asama, "sure");
  if (sonuc === undefined) throw new AjanCiktiHatasi(asama, "ajan sonuç vermedi");
  // Geçerli yapılandırılmış çıktı varken `result` metni (ajan denetimli) giriş hatası sayılmaz.
  const cikti = sonuc.subtype === "success" && !sonuc.is_error && sonuc.structured_output !== undefined;
  if (!cikti) {
    const metin = sonuc.subtype === "success" ? String(sonuc.result ?? "") : (sonuc.errors ?? []).map(String).join("\n");
    if (metin.includes("Not logged in") || metin.includes("/login")) throw new AjanGirisHatasi();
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
          if (surec.pid !== undefined) pgidler.push(surec.pid);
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
      } catch {
        donguHatasi = true;
      }
      if (i.sinyal.aborted) throw iptalHatasi();
      if (sureDoldu) throw new AjanSinirHatasi(i.asama, "sure");
      if (donguHatasi) throw new AjanCiktiHatasi(i.asama, "ajan süreci beklenmedik biçimde bitti");
      return sonucuCevir(i.asama, sonSonuc, i.sema, false);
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
      try {
        rmSync(kok, { recursive: true, force: true });
      } catch {
        /* geçici dizin silinemedi; asıl sonucu ezmez */
      }
      if (kacti) {
        b.kilitle("ajan süreci sonlanmadı");
        // eslint-disable-next-line no-unsafe-finally
        throw new AjanKactiHatasi();
      }
    }
  }
}
