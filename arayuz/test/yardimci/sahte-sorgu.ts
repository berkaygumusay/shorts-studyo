import type { HookCallback, Options, SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import type { Sorgu } from "../../src/gercek-ajan.js";

export type SahteSenaryo = {
  mesajlar?: SDKMessage[];
  firlat?: Error;
  surec?: { komut: string; argv: string[] };
  bekle?: "abort" | number;
  kanca?: { arac: string; girdi: unknown }[];
  /** `options.stderr`e yazılacak metin. */
  stderr?: string;
};

export type Gorulen = { options?: Options; prompt?: string; kancaKararlari: unknown[]; pgid?: number; spawnHatasi?: Error };

export function sahteSorgu(senaryo: SahteSenaryo): { sorgu: Sorgu; gorulen: Gorulen } {
  const gorulen: Gorulen = { kancaKararlari: [] };
  const sorgu: Sorgu = ({ prompt, options }) => {
    gorulen.options = options;
    gorulen.prompt = prompt;
    return (async function* () {
      if (senaryo.stderr !== undefined) options.stderr?.(senaryo.stderr);
      if (senaryo.surec) {
        try {
          const o = await options.spawnClaudeCodeProcess!({
            command: senaryo.surec.komut,
            args: senaryo.surec.argv,
            cwd: options.cwd,
            env: { ...(options.env ?? {}) } as Record<string, string | undefined>,
            signal: options.abortController!.signal,
          });
          gorulen.pgid = (o as unknown as { pid?: number }).pid;
          if (senaryo.bekle === undefined) {
            await new Promise<void>((coz) => {
              if (o.exitCode !== null) return coz();
              o.on("exit", () => coz());
            });
          }
        } catch (h) {
          gorulen.spawnHatasi = h as Error;
          throw h;
        }
      }
      for (const k of senaryo.kanca ?? []) {
        const kanca = options.hooks!.PreToolUse![0]!.hooks[0] as HookCallback;
        gorulen.kancaKararlari.push(
          await kanca({ hook_event_name: "PreToolUse", tool_name: k.arac, tool_input: k.girdi } as never, undefined, {
            signal: options.abortController!.signal,
          }),
        );
      }
      if (senaryo.bekle === "abort") {
        const sinyal = options.abortController!.signal;
        await new Promise<void>((coz) => {
          if (sinyal.aborted) return coz();
          sinyal.addEventListener("abort", () => coz(), { once: true });
        });
        const h = new Error("aborted by SDK");
        h.name = "AbortError";
        throw h;
      } else if (typeof senaryo.bekle === "number") {
        await new Promise((r) => setTimeout(r, senaryo.bekle as number));
      }
      if (senaryo.firlat) throw senaryo.firlat;
      for (const m of senaryo.mesajlar ?? []) yield m;
    })();
  };
  return { sorgu, gorulen };
}
