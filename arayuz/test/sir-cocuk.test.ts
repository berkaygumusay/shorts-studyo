import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { animasyonAraci, type AracOrtami } from "../src/animasyon/araclar.js";
import { cliYoluCoz } from "../src/ana.js";
import { cartesiaAnahtariOku } from "../src/cartesia-anahtari.js";
import { Motor, type Calistirici } from "../src/motor.js";
import { SirHatasi } from "../src/sir-araci.js";
import type { Kokler } from "../src/yollar.js";

const DEPO = path.resolve(import.meta.dirname, "../..");
const SAHTE_SIR = "GIZLI-DEGER-123";
const DOLU = { kod: 0, out: "", err: "" };
const EKSIK = { ...DOLU, kod: 75 };
const SOKET_CIFTI = `
import json, os, socket, sys
sunucu, uygulama = socket.socketpair()
pid = os.fork()
if pid == 0:
    uygulama.close()
    if sunucu.fileno() == 4:
        os.set_inheritable(4, True)
    else:
        os.dup2(sunucu.fileno(), 4, inheritable=True)
        sunucu.close()
    env = {**os.environ, 'STUDYO_SIR_FD': '4'}
    env.pop('ARAYUZ_TEST', None)
    os.execvpe(sys.argv[1], sys.argv[1:], env)
sunucu.close()
uygulama.settimeout(4)
with uygulama, uygulama.makefile('rb') as akis:
    gelen = json.loads(akis.readline())
    assert gelen == {'v': 1, 'kimlik': gelen['kimlik'], 'islem': 'oku', 'sir': 'claude'}
    uygulama.sendall((json.dumps({'v': 1, 'kimlik': gelen['kimlik'], 'tamam': False, 'hata': 'yok'}) + '\\n').encode())
    assert akis.readline() == b''
_, status = os.waitpid(pid, 0)
sys.exit(os.waitstatus_to_exitcode(status))
`;

let k: Kokler;
beforeEach(() => {
  const depo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sir-cocuk-")));
  k = { depo, isler: path.join(depo, "isler"), kesif: path.join(depo, "kesif"),
    inceleme: path.join(depo, "inceleme"), kuyruk: path.join(depo, "kuyruk"), islenen: path.join(depo, "islenen.jsonl") };
  fs.mkdirSync(path.join(depo, "animasyon/lemo-opuscar/.venv/bin"), { recursive: true });
  fs.symlinkSync("/bin/sh", path.join(depo, "animasyon/lemo-opuscar/.venv/bin/python"));
});
afterEach(() => fs.rmSync(k.depo, { force: true, recursive: true }));

describe("fd 4 gerçek çocuk yalıtımı", () => {
  it("motor, animasyon araçları ve ajan başlatıcısı fd 4 soketini veya işaretini devralmaz", () => {
    const denetle = path.join(k.depo, "denetle.py");
    fs.writeFileSync(denetle, `import os, stat\nassert 'STUDYO_SIR_FD' not in os.environ\nassert stat.S_ISCHR(os.fstat(3).st_mode)\nassert stat.S_ISCHR(os.fstat(4).st_mode)\nprint('yalin')\n`);
    const betik = `#!/bin/sh\nexec /usr/bin/env python3 ${JSON.stringify(denetle)}\n`;
    fs.writeFileSync(path.join(k.depo, "motor.sh"), betik, { mode: 0o700 });
    fs.writeFileSync(path.join(k.depo, "sahte-sandbox"), '#!/bin/sh\nshift 2\nexec "$@"\n', { mode: 0o700 });
    fs.mkdirSync(path.join(k.depo, "animasyon/araclar"));
    fs.writeFileSync(path.join(k.depo, "animasyon/araclar/karistir.sh"), betik);
    const kod = `
      import assert from 'node:assert/strict';
      import fs from 'node:fs';
      import { once } from 'node:events';
      import { Motor, gercekCalistirici } from './src/motor.ts';
      import { animasyonAraci } from './src/animasyon/araclar.ts';
      import { kumHavuzundaBaslat } from './src/kum-havuzu.ts';
      import { sirAraciniAc } from './src/sir-araci.ts';
      const k = ${JSON.stringify(k)};
      assert(fs.fstatSync(4).isSocket());
      const araci = sirAraciniAc(process.env);
      assert(araci);
      assert.equal(await araci.oku('claude'), null);
      const env = { PATH: process.env.PATH, STUDYO_SIR_FD: '4' };
      const satirlar = [];
      await new Motor(k, gercekCalistirici, env, (_, akis, metin) => satirlar.push([akis, metin])).sik('is1');
      assert.deepEqual(satirlar.filter(([akis]) => akis === 'out'), [['out', 'yalin']]);
      const ses = await animasyonAraci({ depo: k.depo, calistirici: gercekCalistirici, ortam: env }, 'karistir.sh', [], new AbortController().signal);
      assert.equal(ses.kod, 0, ses.err);
      assert.equal(ses.out.trim(), 'yalin');
      const ajan = kumHavuzundaBaslat('', '/usr/bin/env', ['python3', ${JSON.stringify(denetle)}], {cwd: k.depo, env}, k.depo + '/sahte-sandbox');
      let out = '', err = '';
      ajan.stdout.on('data', (data) => out += data);
      ajan.stderr.on('data', (data) => err += data);
      assert.deepEqual(await once(ajan, 'close'), [0, null], err);
      assert.equal(out.trim(), 'yalin');
      araci.kapat();
    `;
    const sonuc = spawnSync("python3", ["-c", SOKET_CIFTI, process.execPath, "--import", "tsx", "--input-type=module", "-e", kod], {
      cwd: path.join(DEPO, "arayuz"), encoding: "utf8", timeout: 5000,
    });
    expect(sonuc.status, sonuc.stderr).toBe(0);
  });

  it.skipIf(process.platform !== "darwin" || !fs.existsSync(cliYoluCoz(DEPO)))("motor.sh arayuz fd 4'ü gerçek Node girişine taşır", () => {
    const derleyici = path.join(DEPO, "arayuz/node_modules/@esbuild", `${process.platform}-${process.arch}`, "bin/esbuild");
    const derleyiciSarmali = path.join(k.depo, "esbuild");
    const iz = path.join(k.depo, "esbuild-yalin");
    fs.writeFileSync(derleyiciSarmali, `#!/bin/sh
[ -z "\${STUDYO_SIR_FD+x}\${CARTESIA_API_KEY+x}" ] && [ ! -e /dev/fd/4 ] || exit 1
: > ${JSON.stringify(iz)}
exec ${JSON.stringify(derleyici)} "$@"
`, { mode: 0o700 });
    const sonuc = spawnSync("python3", ["-c", SOKET_CIFTI, path.join(DEPO, "motor.sh"), "arayuz"], {
      cwd: DEPO, env: { ...process.env, PATH: `${path.dirname(process.execPath)}:${process.env.PATH}`, MOTOR_ISLER: k.isler,
        ESBUILD_BINARY_PATH: derleyiciSarmali, TSX_DISABLE_CACHE: "1", CARTESIA_API_KEY: SAHTE_SIR },
      encoding: "utf8", timeout: 5000,
    });
    expect(sonuc.status, sonuc.stderr).toBe(1);
    expect(sonuc.stderr).toContain("Claude jetonu Anahtar Zinciri'nde yok (shorts-studyo.sir.claude); Shorts Stüdyo > Sırları taşı");
    expect(fs.existsSync(iz)).toBe(true);
    expect(fs.existsSync(path.join(k.isler, ".arayuz.kilit"))).toBe(false);
  });
});

describe.each(["motor", "animasyon"])("Cartesia %s yolu", (yol) => {
  function kos(oku: () => Promise<string>, calistirici: Calistirici, satir?: ConstructorParameters<typeof Motor>[3]) {
    if (yol === "motor") return new Motor(k, calistirici, {}, satir, { cartesiaAnahtariOku: oku }).seslendir("is1");
    const ortam: AracOrtami = { depo: k.depo, ortam: {}, calistirici, cartesiaAnahtariOku: oku };
    return animasyonAraci(ortam, "tts_cartesia.py", [k.depo, "--voice", "sahte"], new AbortController().signal);
  }

  it("önbellekte sırrı okumaz", async () => {
    const oku = vi.fn();
    const calistir = vi.fn<Calistirici>().mockResolvedValue(DOLU);
    await kos(oku, calistir);
    expect(oku).not.toHaveBeenCalled();
    expect(calistir).toHaveBeenCalledOnce();
    expect(calistir.mock.calls[0]?.[2].env.CARTESIA_API_KEY).toBeUndefined();
  });

  it("sırrı önbellek denemesinden sonra okur, yalnız ücretli çocuğa verir ve çıktıyı maskeler", async () => {
    const gorulen: string[] = [];
    const oku = vi.fn(async (sir: string) => { gorulen.push(sir); return SAHTE_SIR; });
    const calistir = vi.fn<Calistirici>(async (_komut, _arg, sec) => {
      if (sec.env.STUDYO_CARTESIA_ONBELLEK === "1") {
        gorulen.push("önbellek");
        expect(sec.env.CARTESIA_API_KEY).toBeUndefined();
        return EKSIK;
      }
      gorulen.push("ücretli");
      expect(sec.env.CARTESIA_API_KEY).toBe(SAHTE_SIR);
      sec.satir?.("err", `hata: ${SAHTE_SIR}`);
      return { kod: 1, out: SAHTE_SIR, err: SAHTE_SIR };
    });
    const satirlar: string[] = [];
    const sonuc = await kos(() => cartesiaAnahtariOku({ oku }, "eski-anahtar"), calistir,
      (_ad, _akis, metin) => satirlar.push(metin)).catch((hata: unknown) => hata);
    expect(gorulen).toEqual(["önbellek", "cartesia", "ücretli"]);
    expect(JSON.stringify([sonuc, satirlar])).not.toContain(SAHTE_SIR);
    expect(JSON.stringify([sonuc, satirlar])).toContain("***");
  });

  it("aracı ve terminal anahtarı yoksa ücretli çocuk hiç başlamaz", async () => {
    const calistir = vi.fn<Calistirici>().mockResolvedValue(EKSIK);
    const oku = async () => { throw new SirHatasi("araci_yok"); };
    await expect(kos(() => cartesiaAnahtariOku({ oku }), calistir)).rejects.toThrow("Cartesia API anahtarına erişilemedi (araci_yok)");
    expect(calistir).toHaveBeenCalledOnce();
  });

  it("aracı koptuysa terminal anahtarına düşmez; ücretli çocuk başlamaz", async () => {
    const calistir = vi.fn<Calistirici>().mockResolvedValue(EKSIK);
    const oku = async () => { throw new SirHatasi("araci_yok"); };
    await expect(kos(() => cartesiaAnahtariOku({ oku }, "terminal-anahtari"), calistir)).rejects.toThrow("(araci_yok)");
    expect(calistir).toHaveBeenCalledOnce();
  });

  it("aracısız açılışta terminal anahtarı kullanılır, yoksa ücretli çocuk başlamaz", async () => {
    await expect(cartesiaAnahtariOku(undefined, "terminal-anahtari")).resolves.toBe("terminal-anahtari");
    await expect(cartesiaAnahtariOku(undefined)).rejects.toThrow("Cartesia API anahtarı yok");
  });
});
