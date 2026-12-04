import { spawn, spawnSync, type ChildProcess, type ChildProcessWithoutNullStreams, type SpawnOptions, type SpawnSyncOptionsWithStringEncoding } from "node:child_process";
import { closeSync, openSync } from "node:fs";

type GirdiCikti = "pipe" | "ignore" | "inherit";
type Standart = [GirdiCikti, GirdiCikti, GirdiCikti];
type Asenkron = Omit<SpawnOptions, "stdio">;
type Eszamanli = Omit<SpawnSyncOptionsWithStringEncoding, "stdio" | "encoding">;

function cocukOrtami(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(env).filter(([ad]) => ad.toUpperCase() !== "STUDYO_SIR_FD" &&
    (env !== process.env || ad.toUpperCase() !== "CARTESIA_API_KEY")));
}

function yalinTanimlayicilar<T>(standart: Standart, calistir: (stdio: [...Standart, number, number]) => T): T {
  const bos = openSync("/dev/null", "r+");
  try {
    return calistir([...standart, bos, bos]);
  } finally {
    closeSync(bos);
  }
}

export function cocukBaslat(komut: string, argv: string[], secenek: Asenkron, standart: ["pipe", "pipe", "pipe"]): ChildProcessWithoutNullStreams;
export function cocukBaslat(komut: string, argv: string[], secenek: Asenkron, standart: ["ignore", "pipe", "pipe"]): ChildProcess & Pick<ChildProcessWithoutNullStreams, "stdout" | "stderr">;
export function cocukBaslat(komut: string, argv: string[], secenek: Asenkron, standart: Standart): ChildProcess;
export function cocukBaslat(komut: string, argv: string[], secenek: Asenkron, standart: Standart): ChildProcess {
  return yalinTanimlayicilar(standart, (stdio) => spawn(komut, argv, { ...secenek, env: cocukOrtami(secenek.env), stdio }));
}

export function cocukBekle(komut: string, argv: string[], secenek: Eszamanli = {}, standart: Standart = ["pipe", "pipe", "pipe"]) {
  return yalinTanimlayicilar(standart, (stdio) => spawnSync(komut, argv, { ...secenek, env: cocukOrtami(secenek.env), stdio, encoding: "utf8" }));
}
