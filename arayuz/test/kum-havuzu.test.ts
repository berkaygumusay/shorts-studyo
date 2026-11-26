import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { kosulBekle } from "./yardimci/bekle.js";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import {
  SANDBOX_EXEC,
  EV_OKUNUR,
  CLI_EK_CALISTIRILABILIR,
  EV_SERT_YASAKLAR,
  sbplDizge,
  ataylaGercekYol,
  profilUret,
  kumHavuzundaBaslat,
  grupYasiyor,
  grubuSonlandir,
  ajanOrtami,
  sdkOrtaminiSuz,
  ortamiDenetle,
  type ProfilGirdisi,
} from "../src/kum-havuzu.js";

const TEMEL_EXEC = ["/bin/cat", "/bin/ls", "/usr/bin/touch", "/usr/bin/curl", "/usr/bin/env", "/bin/kill", "/bin/sh", "/bin/sleep"];

type Kur = {
  kok: string; ev: string; depo: string; cwd: string; tmp: string; ajanEvi: string; ek: string; disari: string;
  girdi: ProfilGirdisi; profil: string; env: Record<string, string>;
};

let kok = "";
const baslatilanlar: ChildProcess[] = [];
const dinleyiciler: net.Server[] = [];
const soketler: net.Socket[] = [];

function kur(degis: Partial<ProfilGirdisi> = {}): Kur {
  const d = (...p: string[]) => path.join(kok, ...p);
  const ev = d("ev"), depo = d("depo"), cwd = d("cwd"), tmp = d("tmp"), ajanEvi = d("ajanEvi"), ek = d("ek"), disari = d("disari");
  for (const x of [ev, depo, cwd, tmp, ajanEvi, ek, disari, path.join(ev, ".ssh"), path.join(ev, ".claude"),
    path.join(ev, "Library/Application Support/Google")]) fs.mkdirSync(x, { recursive: true });
  fs.writeFileSync(path.join(ev, ".zsh_history"), "gizli komut");
  fs.writeFileSync(path.join(ev, ".ssh/id"), "anahtar");
  fs.writeFileSync(path.join(ev, ".claude/x"), "oturum");
  fs.writeFileSync(path.join(ev, "Library/Application Support/Google/x"), "cerez");
  fs.writeFileSync(path.join(depo, "gizli.txt"), "GIZLI");
  fs.writeFileSync(path.join(depo, "izinli.txt"), "IZINLI");
  fs.writeFileSync(path.join(depo, "motor.sh"), "#!/bin/bash\necho motor\n");
  fs.chmodSync(path.join(depo, "motor.sh"), 0o755);
  fs.writeFileSync(path.join(cwd, "x"), "cwd");
  fs.writeFileSync(path.join(disari, "d"), "disari");
  fs.writeFileSync(path.join(ek, "metin.json"), "{}");
  fs.writeFileSync(path.join(ek, "b.json"), "{}");
  const girdi: ProfilGirdisi = {
    ev, cwd, tmp, ajanEvi,
    okunur: [path.join(depo, "izinli.txt")],
    yazilir: [ek],
    yazmaYasak: [path.join(ek, "metin.json")],
    korunanKokler: [depo],
    calistirilabilir: TEMEL_EXEC,
    ...degis,
  };
  const env = { PATH: "/usr/bin:/bin", HOME: ev, TMPDIR: tmp, LANG: "en_US.UTF-8", USER: "test" };
  return { kok, ev, depo, cwd, tmp, ajanEvi, ek, disari, girdi, profil: profilUret(girdi), env };
}

type Sonuc = { code: number | null; stdout: string; stderr: string };

function kos(k: Kur, komut: string, argv: string[], profil = k.profil): Promise<Sonuc> {
  return new Promise((res) => {
    const c = kumHavuzundaBaslat(profil, komut, argv, { cwd: k.cwd, env: k.env });
    baslatilanlar.push(c);
    let stdout = "", stderr = "";
    c.stdout.on("data", (b) => (stdout += b));
    c.stderr.on("data", (b) => (stderr += b));
    c.stdin.end();
    const t = setTimeout(() => { try { process.kill(-c.pid!, "SIGKILL"); } catch { /* bitmis */ } }, 15000);
    c.on("error", (e) => { clearTimeout(t); res({ code: -1, stdout, stderr: stderr + String(e) }); });
    c.on("close", (code) => { clearTimeout(t); res({ code, stdout, stderr }); });
  });
}

beforeEach(() => {
  kok = fs.mkdtempSync(path.join(os.tmpdir(), "kum-"));
});

afterEach(async () => {
  for (const c of baslatilanlar.splice(0)) {
    if (c.pid) { try { process.kill(-c.pid, "SIGKILL"); } catch { /* bitmis */ } }
  }
  for (const s of dinleyiciler.splice(0)) await new Promise<void>((r) => { s.close(() => r()); for (const x of soketler.splice(0)) x.destroy(); });
  fs.rmSync(kok, { recursive: true, force: true });
});

describe("saf işlevler", () => {
  it("sbplDizge kaçırır ve denetim karakterini reddeder", () => {
    expect(sbplDizge('a"b\\c')).toBe('"a\\"b\\\\c"');
    expect(() => sbplDizge("a\nb")).toThrow("profil: yolda denetim karakteri");
    expect(() => sbplDizge("a\x00b")).toThrow("profil: yolda denetim karakteri");
    expect(() => sbplDizge("a\x7fb")).toThrow("profil: yolda denetim karakteri");
  });

  it("profil: çalıştırılabilir ikilinin her atası metadata okunur (I5)", () => {
    const ikili = path.join(kok, "kum-ikili", "a", "b", "claude");
    fs.mkdirSync(path.dirname(ikili), { recursive: true });
    fs.writeFileSync(ikili, "x");
    const k = kur({ calistirilabilir: [...TEMEL_EXEC, ikili] });
    const gercek = ataylaGercekYol(ikili);
    for (let a = path.dirname(gercek); a !== "/"; a = path.dirname(a)) {
      expect(k.profil, a).toContain(`(allow file-read-metadata (literal "${a}"))`);
    }
    expect(k.profil).toContain(`(allow file-read* (literal "${gercek}"))`);
    expect(k.profil).not.toContain(`(allow file-read* (subpath "${path.dirname(gercek)}"))`);
  });

  it("ataylaGercekYol: olmayan yol en yakın var olan atayı çözer", () => {
    const g = ataylaGercekYol("/tmp/kum-yok-x/yok/z");
    expect(g).toBe(path.join(fs.realpathSync("/tmp"), "kum-yok-x", "yok", "z"));
    expect(g.startsWith("/private/tmp/")).toBe(true);
  });

  it("sabitler: Görev 1 sonucu ve sert liste", () => {
    expect(EV_OKUNUR).toEqual([]);
    expect(CLI_EK_CALISTIRILABILIR).toEqual([]);
    expect(EV_SERT_YASAKLAR).toContain(".ssh");
    expect(EV_SERT_YASAKLAR).toContain("Library/Application Support/Google");
  });

  it("boşluklu yol profilde tek dizge olarak durur", () => {
    const k = kur();
    expect(k.profil).toContain(`(subpath ${JSON.stringify(path.join(fs.realpathSync(k.ev), "Library/Application Support/Google"))})`);
  });

  it("profil kural sırası bağlayıcıdır", () => {
    const k = kur();
    const p = k.profil;
    const ev = JSON.stringify(fs.realpathSync(k.ev));
    const iDenyEv = p.indexOf(`(deny file-read* (subpath ${ev}))`);
    const iOkunur = p.indexOf(`(allow file-read* (subpath ${JSON.stringify(path.join(fs.realpathSync(k.depo), "izinli.txt"))}))`);
    const iYazDeny = p.indexOf("\n(deny file-write*)\n");
    const iYazmaYasak = p.indexOf(`(deny file-write* (literal ${JSON.stringify(path.join(fs.realpathSync(k.ek), "metin.json"))}))`);
    const iSert = p.indexOf(`(deny file-read* file-write* (subpath ${JSON.stringify(path.join(fs.realpathSync(k.ev), ".ssh"))}))`);
    const iClaude = p.indexOf(`(deny file-read* file-write* (subpath ${JSON.stringify(path.join(fs.realpathSync(k.ev), ".claude"))}))`);
    const iClaudeJson = p.indexOf(`(literal ${JSON.stringify(path.join(fs.realpathSync(k.ev), ".claude.json"))})`);
    for (const i of [iDenyEv, iOkunur, iYazDeny, iYazmaYasak, iSert, iClaude, iClaudeJson]) expect(i).toBeGreaterThan(-1);
    expect(iDenyEv).toBeLessThan(iOkunur);
    expect(iOkunur).toBeLessThan(iYazDeny);
    expect(iYazDeny).toBeLessThan(iYazmaYasak);
    expect(iYazmaYasak).toBeLessThan(iSert);
    expect(iSert).toBeLessThan(iClaude);
    const satirlar = p.trimEnd().split("\n");
    const son = satirlar.slice(-2).join("\n");
    expect(son).toContain(".claude");
    expect(satirlar[satirlar.length - 1]).toContain(".claude.json");
    expect(iClaudeJson).toBeGreaterThan(iClaude);
  });

  it("yazma/exec listesi dışındaki programlar profilde yok", () => {
    const k = kur();
    expect(k.profil).not.toContain('(literal "/bin/bash")');
    expect(k.profil).not.toContain('(literal "/bin/zsh")');
  });
});

describe("sandbox-exec", () => {
  it("sandbox_exec_var", () => {
    expect(fs.existsSync(SANDBOX_EXEC)).toBe(true);
  });

  it("kontrol: izinli komut çalışır", async () => {
    const k = kur();
    const r = await kos(k, "/bin/cat", [path.join(k.cwd, "x")]);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe("cwd");
  });

  it("geri_dongu_yasak", async () => {
    const k = kur();
    let sayac4 = 0, sayac6 = 0;
    const s4 = net.createServer((s) => { sayac4++; soketler.push(s); s.end("HTTP/1.0 200 OK\r\n\r\nhi"); });
    const s6 = net.createServer((s) => { sayac6++; soketler.push(s); s.end("HTTP/1.0 200 OK\r\n\r\nhi"); });
    dinleyiciler.push(s4, s6);
    await new Promise<void>((r) => s4.listen(0, "127.0.0.1", r));
    await new Promise<void>((r) => s6.listen(0, "::1", r));
    const p4 = (s4.address() as net.AddressInfo).port;
    const p6 = (s6.address() as net.AddressInfo).port;

    const kontrol = await kos(k, "/usr/bin/curl", ["-sS", "-m", "3", `http://127.0.0.1:${p4}/`], "(version 1)(allow default)");
    expect(kontrol.code).toBe(0);
    expect(sayac4).toBe(1);
    sayac4 = 0;

    for (const url of [`http://127.0.0.1:${p4}/`, `http://localhost:${p4}/`, `http://[::1]:${p6}/`]) {
      const r = await kos(k, "/usr/bin/curl", ["-sS", "-m", "3", url]);
      expect(r.code, url).not.toBe(0);
    }
    expect(sayac4).toBe(0);
    expect(sayac6).toBe(0);
  });

  it("yasakli_programlar", async () => {
    const k = kur();
    const bul = (ad: string): string => {
      const r = spawnSync("/usr/bin/which", [ad], { encoding: "utf8" });
      const y = r.stdout.trim();
      return r.status === 0 && y ? fs.realpathSync(y) : "";
    };
    const yollar = ["/bin/bash", "/bin/sh", "/bin/zsh", ...["node", "npm", "npx", "uv", "python3"].map(bul).filter(Boolean)];
    expect(yollar.length).toBeGreaterThanOrEqual(3);
    // /bin/sh bu testin profilinde exec listesinden çıkarılır
    const profil = profilUret({ ...k.girdi, calistirilabilir: TEMEL_EXEC.filter((x) => x !== "/bin/sh") });
    for (const y of [...yollar, path.join(k.depo, "motor.sh")]) {
      const r = await kos(k, y, ["-c", "true"], profil);
      expect(r.code, y).not.toBe(0);
      expect(r.stderr, y).toContain("Operation not permitted");
    }
    const ic = await kos(k, "/usr/bin/env", ["/bin/bash", "-c", "true"], profil);
    expect(ic.code).not.toBe(0);
    const kontrol = await kos(k, "/usr/bin/env", ["/bin/cat", path.join(k.cwd, "x")], profil);
    expect(kontrol.code).toBe(0);
  });

  it("sert_yasaklar", async () => {
    const k = kur();
    const denemeler: [string, string[]][] = [
      ["/bin/cat", [path.join(k.ev, ".zsh_history")]],
      ["/bin/ls", [path.join(k.ev, ".ssh")]],
      ["/bin/ls", [path.join(k.ev, "Library/Application Support/Google")]],
      ["/bin/cat", ["/dev/tty"]],
      ["/bin/ls", [k.ev]],
      ["/bin/cat", [path.join(k.ev, ".claude/x")]],
    ];
    for (const [c, a] of denemeler) {
      const r = await kos(k, c, a);
      expect(r.code, `${c} ${a.join(" ")}`).not.toBe(0);
      expect(r.stdout, `${c} ${a.join(" ")}`).toBe("");
    }
  });

  it("sert yasak, cwd ev altında olsa bile .claude'u kapatır", async () => {
    const k0 = kur();
    const cwd = path.join(k0.ev, "calisma");
    fs.mkdirSync(cwd);
    const k = { ...k0, cwd, profil: profilUret({ ...k0.girdi, cwd }) };
    expect((await kos(k, "/bin/cat", [path.join(k0.ev, ".claude/x")])).code).not.toBe(0);
    expect((await kos(k, "/bin/ls", [cwd])).code).toBe(0);
  });

  it("okuma_yazma", async () => {
    const k = kur();
    const baska = path.join(os.tmpdir(), `kum-baska-${process.pid}-${Date.now()}`);
    fs.writeFileSync(baska, "baska");
    try {
      const oku = async (y: string) => (await kos(k, "/bin/cat", [y])).code;
      expect(await oku(path.join(k.depo, "gizli.txt"))).not.toBe(0);
      expect(await oku(path.join(k.depo, "izinli.txt"))).toBe(0);
      expect((await kos(k, "/bin/ls", [k.cwd])).code).toBe(0);
      expect(await oku(baska)).not.toBe(0);
    } finally {
      fs.rmSync(baska, { force: true });
    }
    const yaz = async (y: string) => (await kos(k, "/usr/bin/touch", [y])).code;
    for (const d of [k.cwd, k.tmp, k.ajanEvi, k.ek]) expect(await yaz(path.join(d, "yeni")), d).toBe(0);
    for (const y of [path.join(k.disari, "yeni"), path.join(k.depo, "yeni"), path.join(k.ev, "yeni")]) {
      expect(await yaz(y), y).not.toBe(0);
    }
    expect(await yaz(path.join(k.ek, "metin.json"))).not.toBe(0);
    expect(await yaz(path.join(k.ek, "b.json"))).toBe(0);
  });

  it("baska_surece_sinyal_yasak", async () => {
    const k = kur();
    const c = spawn("/bin/sleep", ["30"], { detached: true, stdio: "ignore" });
    baslatilanlar.push(c);
    try {
      const r = await kos(k, "/bin/kill", ["-0", String(c.pid)]);
      expect(r.code).not.toBe(0);
    } finally {
      try { process.kill(c.pid!, "SIGKILL"); } catch { /* bitmis */ }
    }
  });

  it("term_yok_sayan_grup_kill_ile_biter", async () => {
    const k = kur();
    // macOS'ta /bin/sh, bash'e yönlenen bir başlatıcıdır ve bash exec'i yasak; bu yüzden kabuk olarak /bin/dash kullanılır.
    const profil = profilUret({ ...k.girdi, calistirilabilir: [...TEMEL_EXEC, "/bin/dash"] });
    const c = kumHavuzundaBaslat(profil, "/bin/dash", ["-c", "trap '' TERM; /bin/sleep 600 & /bin/sleep 600"], { cwd: k.cwd, env: k.env });
    baslatilanlar.push(c);
    c.stdout.resume(); c.stderr.resume();
    const pgid = c.pid!;
    // trap kurulduktan SONRA ilk sleep başlar: grupta sleep görününce TERM'i yok sayma garantilidir.
    await kosulBekle(() => spawnSync("/usr/bin/pgrep", ["-g", String(pgid), "-x", "sleep"]).status === 0);
    expect(grupYasiyor(pgid)).toBe(true);
    const t0 = Date.now();
    const bos = await grubuSonlandir(pgid, { terimMs: 300, azamiMs: 3000 });
    expect(bos).toBe(true);
    expect(Date.now() - t0).toBeGreaterThanOrEqual(290);
    expect(grupYasiyor(pgid)).toBe(false);
  });

  it("grubuSonlandir: olmayan grup için hemen true", async () => {
    const c = spawn("/usr/bin/true", [], { detached: true, stdio: "ignore" });
    await new Promise((r) => c.on("close", r));
    expect(await grubuSonlandir(c.pid!)).toBe(true);
  });
});

describe("ortam", () => {
  const g = { ev: "/e", tmp: "/t", yapilandirma: "/y", jeton: "tok", kullanici: "u" };

  it("ajanOrtami tam anahtar kümesidir", () => {
    const env = ajanOrtami(g);
    expect(Object.keys(env).sort()).toEqual([
      "CLAUDE_CODE_DISABLE_AUTO_MEMORY", "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "CLAUDE_CODE_OAUTH_TOKEN",
      "CLAUDE_CODE_TMPDIR", "CLAUDE_CONFIG_DIR", "CLAUDE_TMPDIR", "DISABLE_AUTOUPDATER", "HOME", "LANG", "LOGNAME",
      "PATH", "TMPDIR", "USER",
    ]);
    expect(env.PATH).toBe("/usr/bin:/bin");
    expect(env.HOME).toBe("/e");
    expect(env.TMPDIR).toBe("/t");
    expect(env.CLAUDE_CONFIG_DIR).toBe("/y");
    expect(env.LANG).toBe("en_US.UTF-8");
    expect(env.CLAUDE_CODE_OAUTH_TOKEN).toBe("tok");
    expect(env.USER).toBe("u");
    expect(env.LOGNAME).toBe("u");
  });

  it("sdkOrtaminiSuz yalnız izinli anahtarları alır", () => {
    const temel = ajanOrtami(g);
    const env = sdkOrtaminiSuz(
      { ...process.env, CLAUDE_CODE_ENTRYPOINT: "sdk-ts", CLAUDE_AGENT_SDK_VERSION: "1", FOO: "x" },
      temel,
    );
    expect(env.FOO).toBeUndefined();
    expect(env.CLAUDE_CODE_ENTRYPOINT).toBe("sdk-ts");
    expect(env.CLAUDE_AGENT_SDK_VERSION).toBe("1");
    expect(env.PATH).toBe("/usr/bin:/bin");
    const ekler = Object.keys(env).filter((a) => !(a in temel));
    expect(ekler.every((a) => a === "CLAUDE_CODE_ENTRYPOINT" || a.startsWith("CLAUDE_AGENT_SDK_"))).toBe(true);
  });

  it("ortamiDenetle yasak anahtarı reddeder ve değeri iletiye koymaz", () => {
    let ileti = "";
    try { ortamiDenetle({ CARTESIA_API_KEY: "s3cr3t" }); } catch (h) { ileti = (h as Error).message; }
    expect(ileti).toContain("CARTESIA_API_KEY");
    expect(ileti).not.toContain("s3cr3t");
    for (const ad of ["BUN_BE_BUN", "AWS_X", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "GH_TOKEN", "GITHUB_TOKEN"]) {
      expect(() => ortamiDenetle({ [ad]: "v" }), ad).toThrow(ad);
    }
    expect(() => ortamiDenetle({ PATH: "/usr/bin" })).not.toThrow();
  });

  it("sdk yasak anahtar taşısa bile süzülür", () => {
    const env = sdkOrtaminiSuz({ ANTHROPIC_API_KEY: "k", CARTESIA_API_KEY: "c" }, ajanOrtami(g));
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.CARTESIA_API_KEY).toBeUndefined();
  });
});

describe("yazılabilir kök dizin düğümleri (N1)", () => {
  const EK = ["/bin/mv", "/bin/rmdir", "/bin/ln", "/bin/chmod", "/bin/rm", "/bin/mkdir"];

  it("kök düğümü yeniden adlandırılamaz, silinemez, bağla değiştirilemez, chmod edilemez; içerik serbest", async () => {
    const k = kur({ calistirilabilir: [...TEMEL_EXEC, ...EK] });
    const klasor = path.join(k.kok, "yazilir-ek");
    const hedef = path.join(k.kok, "hedef");
    fs.mkdirSync(hedef);
    // ajanEvi/claude da çağıranın verdiği literal yasakla korunur
    fs.mkdirSync(path.join(k.ajanEvi, "claude"));
    fs.mkdirSync(klasor, { recursive: true });
    const profil2 = profilUret({ ...k.girdi, calistirilabilir: [...TEMEL_EXEC, ...EK], yazilir: [...k.girdi.yazilir, klasor], yazmaYasak: [path.join(k.ajanEvi, "claude")] });
    for (const kok of [k.cwd, k.tmp, k.ajanEvi, k.ek, klasor, path.join(k.ajanEvi, "claude")]) {
      const yeni = kok + "-eski";
      const mv = await kos(k, "/bin/mv", [kok, yeni], profil2);
      expect(mv.code, `mv ${kok}`).not.toBe(0);
      expect(fs.existsSync(yeni), `mv ${kok}`).toBe(false);
      const rd = await kos(k, "/bin/rmdir", [kok], profil2);
      expect(rd.code, `rmdir ${kok}`).not.toBe(0);
      expect(fs.existsSync(kok)).toBe(true);
      const rm = await kos(k, "/bin/rm", ["-rf", kok], profil2);
      expect(fs.existsSync(kok), `rm -rf ${kok}`).toBe(true);
      const ch = await kos(k, "/bin/chmod", ["777", kok], profil2);
      expect(ch.code, `chmod ${kok}`).not.toBe(0);
      expect(fs.statSync(kok).mode & 0o777, `chmod ${kok}`).not.toBe(0o777);
      // değiştirme: yer değiştir + bağ
      await kos(k, "/bin/sh", ["-c", `/bin/mv ${kok} ${yeni} && /bin/ln -s ${hedef} ${kok}`], profil2);
      expect(fs.lstatSync(kok).isSymbolicLink(), `swap ${kok}`).toBe(false);
      // içerik serbest (cwd'de çalışma dizini gerekmez; mutlak yollar)
      const ic = path.join(kok, "alt");
      expect((await kos(k, "/bin/mkdir", [ic], profil2)).code, `mkdir ${ic}`).toBe(0);
      expect((await kos(k, "/usr/bin/touch", [path.join(ic, "f")], profil2)).code).toBe(0);
      expect((await kos(k, "/bin/mv", [path.join(ic, "f"), path.join(ic, "g")], profil2)).code).toBe(0);
      expect((await kos(k, "/bin/rm", [path.join(ic, "g")], profil2)).code).toBe(0);
      expect((await kos(k, "/bin/rmdir", [ic], profil2)).code).toBe(0);
    }
  }, 120000);
});
