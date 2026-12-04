import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import type { SDKMessage, SDKResultMessage } from "@anthropic-ai/claude-agent-sdk";
import type { AjanAsamasi, AjanIstegi, AjanSinirlari } from "../src/ajan.js";
import { RET_NEDENI } from "../src/ajan-izinleri.js";
import { AjanCiktiHatasi, AjanGirisHatasi, AjanKactiHatasi, AjanOturumYokHatasi, AjanSinirHatasi } from "../src/hatalar.js";
import { GercekAjan, artikAjaniTemizle, oksuzSeslendirBitsin, oksuzSeslendirVarMi, baslangicOku, komutMotorMu, kayitDizini, kayitSil, kayitYaz, kayitYolu, ciktiSemasi, sonucuCevir, type GercekAjanBagimliliklari } from "../src/gercek-ajan.js";
import { grupYasiyor, kumHavuzundaBaslat } from "../src/kum-havuzu.js";
import { KurguCiktisiSemasi, MetinDenetimiSemasi } from "../src/semalar.js";
import { sahteSorgu, type SahteSenaryo } from "./yardimci/sahte-sorgu.js";
import { kosulBekle } from "./yardimci/bekle.js";

const JETON = "sk-ant-oat-TEST-SIZINTI";
const ASAMALAR: AjanAsamasi[] = ["tur", "konu", "metin", "metin_duzelt", "metin_denetle", "kurgu", "kurgu_duzelt", "kurgu_bak", "yayin_oner", "pa_arastirma"];
const SEMA = z.object({ x: z.string() });
// macOS /bin/sh yeniden bash'e exec eder; yalnız /bin/sh izinli profilde çalışmaz. /bin/dash kullanılır (Görev 2).
const KABUK = "/bin/dash";
const UZUN = ["-c", "trap '' TERM; /bin/sleep 600 & /bin/sleep 600"];

let kok = "";
let pgidler: number[] = [];

const d = (...p: string[]) => path.join(kok, ...p);
const EV = () => d("ev");
const ISLER = () => d("isler");

function sinirlar(): AjanSinirlari {
  return Object.fromEntries(ASAMALAR.map((a) => [a, { azami_tur: 40, sure_sn: 30, butce_usd: 2 }])) as AjanSinirlari;
}

function bagimlilik(ek: Partial<GercekAjanBagimliliklari> = {}): GercekAjanBagimliliklari & { kilitler: string[]; coz: string[] } {
  const kilitler: string[] = [];
  const coz: string[] = [];
  return {
    cliYolu: KABUK,
    jeton: JETON,
    ajanEvi: d("ajanEvi"),
    isler: d("isler"),
    istemDizini: d("istemler"),
    sinirlar: sinirlar(),
    modeller: { coz: (a) => (coz.push(a), "claude-sonnet-5-5") },
    kilitle: (n) => kilitler.push(n),
    korunanKokler: [d("korunan")],
    ev: d("ev"),
    geciciKok: d("gecici"),
    ekCalistirilabilir: ["/bin/sleep"],
    sonlandirma: { terimMs: 300, azamiMs: 3000 },
    kilitler,
    coz,
    ...ek,
  };
}

const U1 = "3f2b8c1e-9a4d-4e7b-8c55-0a1b2c3d4e5f";

function istek(ek: Partial<AjanIstegi<{ x: string }>> = {}): AjanIstegi<{ x: string }> & { olaylar: string[] } {
  const olaylar: string[] = [];
  return {
    asama: "metin",
    girdi: { a: 1 },
    sema: SEMA,
    calismaDizini: d("is"),
    okunur: [d("is", "is.json"), d("is", "dokum"), d("is", "kare"), d("is", "kontrol")],
    oturum: null,
    sinyal: new AbortController().signal,
    olay: (m) => olaylar.push(m),
    olaylar,
    ...ek,
  };
}

function basariMesaji(cikti: unknown = { x: "tamam" }): SDKResultMessage {
  return { type: "result", subtype: "success", is_error: false, result: "", structured_output: cikti, session_id: "s9", total_cost_usd: 0 } as unknown as SDKResultMessage;
}

function hataMesaji(subtype: string, errors: string[] = []): SDKResultMessage {
  return { type: "result", subtype, is_error: true, errors, session_id: "s9" } as unknown as SDKResultMessage;
}

function calistir(s: SahteSenaryo, bag = bagimlilik(), i = istek()) {
  const f = sahteSorgu(s);
  const ajan = new GercekAjan({ ...bag, sorgu: f.sorgu });
  const sonuc = ajan.calistir(i);
  if (s.surec) void sonuc.catch(() => undefined);
  return { ...f, sonuc, bag, i };
}

const sonucuBekleme = (p: Promise<unknown>) => p.then(() => undefined, (h: Error) => h);
const geciciKalan = () => fs.readdirSync(d("gecici"));

beforeEach(() => {
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "gercek-ajan-")));
  for (const x of ["ajanEvi", "ev", "isler", "gecici", "korunan", "istemler", "is/dokum", "is/kare"]) fs.mkdirSync(d(x), { recursive: true });
  fs.writeFileSync(d("is", "is.json"), "{}");
  for (const a of ASAMALAR) fs.writeFileSync(d("istemler", `${a}.md`), `# istem ${a}\n`);
  pgidler = [];
});

afterEach(() => {
  for (const p of pgidler) {
    try {
      process.kill(-p, "SIGKILL");
    } catch {
      /* zaten yok */
    }
  }
  fs.rmSync(kok, { recursive: true, force: true });
});

const izle = (g: { pgid?: number }) => {
  if (g.pgid !== undefined) pgidler.push(g.pgid);
};

describe("GercekAjan.secenekler", () => {
  it("SDK seçeneklerini spec'e göre kurar", async () => {
    process.env.ARAYUZ_TEST = "1";
    const bag = bagimlilik();
    const { gorulen, sonuc } = calistir({ mesajlar: [basariMesaji()] }, bag);
    await sonuc;
    const o = gorulen.options!;
    expect(o.settingSources).toEqual([]);
    expect(o.strictMcpConfig).toBe(true);
    expect(o.mcpServers).toEqual({});
    expect(o.permissionMode).toBe("dontAsk");
    expect(o.tools).toEqual(["Read", "Glob", "Grep", "WebSearch", "WebFetch"]);
    expect(o.allowedTools).toEqual(o.tools);
    for (const a of ["Bash", "Task", "Write"]) expect(o.disallowedTools).toContain(a);
    for (const a of o.tools as string[]) expect(o.disallowedTools).not.toContain(a);
    expect(o.maxTurns).toBe(40);
    expect(o.maxBudgetUsd).toBe(2);
    expect(o.model).toBe("claude-sonnet-5-5");
    expect(o.systemPrompt).toEqual({ type: "custom", prompt: "# istem metin\n", snapshot: false });
    const sema = o.outputFormat!.schema as Record<string, unknown>;
    expect(sema.type).toBe("object");
    expect("$schema" in sema).toBe(false);
    expect(o.additionalDirectories!.sort()).toEqual([d("is", "dokum"), d("is", "kare")].sort());
    expect("resume" in o).toBe(false);
    expect(o.hooks!.PreToolUse![0]!.onFailure).toBe("block");
    expect(o.cwd!.startsWith(d("gecici") + path.sep)).toBe(true);
    expect(o.cwd!.startsWith(d("korunan"))).toBe(false);
    expect(Object.keys(o.env!).sort()).toEqual(
      ["PATH", "HOME", "TMPDIR", "CLAUDE_CODE_TMPDIR", "CLAUDE_TMPDIR", "CLAUDE_CONFIG_DIR", "LANG", "USER", "LOGNAME", "CLAUDE_CODE_OAUTH_TOKEN", "DISABLE_AUTOUPDATER", "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "CLAUDE_CODE_DISABLE_AUTO_MEMORY"].sort(),
    );
    expect(o.env!.CLAUDE_CODE_OAUTH_TOKEN).toBe(JETON);
    expect("ARAYUZ_TEST" in o.env!).toBe(false);
    expect(o.env!.TMPDIR).toBe(o.env!.CLAUDE_CODE_TMPDIR);
    expect(o.env!.TMPDIR!.startsWith(d("gecici"))).toBe(true);
    delete process.env.ARAYUZ_TEST;
  });

  it("sürdürülen oturumda da aşamanın kendi istemi snapshot'sız verilir", async () => {
    const bag = bagimlilik();
    const taze = calistir({ mesajlar: [basariMesaji()] }, bag, istek({ asama: "metin" }));
    await taze.sonuc;
    expect(taze.gorulen.options!.systemPrompt).toEqual({ type: "custom", prompt: "# istem metin\n", snapshot: false });
    // Başka aşamanın başlattığı oturumu sürdüren aşama (ör. kurgu_bak): SDK varsayılanı eski istemi korurdu.
    const surdur = calistir({ mesajlar: [basariMesaji()] }, bag, istek({ asama: "kurgu_bak", oturum: U1 }));
    await surdur.sonuc;
    expect(surdur.gorulen.options!.resume).toBe(U1);
    expect(surdur.gorulen.options!.systemPrompt).toEqual({ type: "custom", prompt: "# istem kurgu_bak\n", snapshot: false });
  });

  it("oturum varsa resume verir ve modeli her koşuda çözer", async () => {
    const bag = bagimlilik();
    const a = calistir({ mesajlar: [basariMesaji()] }, bag, istek({ oturum: U1 }));
    await a.sonuc;
    expect(a.gorulen.options!.resume).toBe(U1);
    const b = calistir({ mesajlar: [basariMesaji()] }, bag);
    await b.sonuc;
    expect(bag.coz).toEqual(["metin", "metin"]);
  });
});

describe("prompt", () => {
  it("prompt_okunur_ve_girdi", async () => {
    const i = istek();
    const { gorulen, sonuc } = calistir({ mesajlar: [basariMesaji()] }, bagimlilik(), i);
    await sonuc;
    expect(JSON.parse(gorulen.prompt!)).toEqual({ okunur: i.okunur, girdi: i.girdi });
    expect(Object.keys(JSON.parse(gorulen.prompt!)).sort()).toEqual(["girdi", "okunur"]);
  });
});

describe("ciktiSemasi", () => {
  it("cikti_semasi_schema_anahtarsiz", () => {
    const k = ciktiSemasi(KurguCiktisiSemasi);
    expect("$schema" in k).toBe(false);
    expect(k.type).toBe("object");
    expect(k.required as string[]).toEqual(expect.arrayContaining(["kurgu", "paket"]));
    expect("$schema" in ciktiSemasi(MetinDenetimiSemasi)).toBe(false);
  });
});

describe("sonucuCevir", () => {
  const dene = (s: SDKResultMessage | undefined, sureDoldu = false) => {
    try {
      return sonucuCevir("metin", s, SEMA, sureDoldu);
    } catch (h) {
      return h as Error;
    }
  };

  it("sonuc_eslemesi", () => {
    const t: [string, Error | unknown, string][] = [
      ["süre", dene(basariMesaji(), true), "ajan süre sınırını aştı (metin)"],
      ["yok", dene(undefined), "ajan çıktısı geçersiz (metin): ajan sonuç vermedi"],
      ["tur", dene(hataMesaji("error_max_turns")), "ajan tur sınırını aştı (metin)"],
      ["bütçe", dene(hataMesaji("error_max_budget_usd")), "ajan bütçe sınırını aştı (metin)"],
      ["yürütme", dene(hataMesaji("error_during_execution", ["ZEHIR"])), "ajan çıktısı geçersiz (metin): ajan çıktı üretemedi"],
      ["yeniden", dene(hataMesaji("error_max_structured_output_retries")), "ajan çıktısı geçersiz (metin): ajan çıktı üretemedi"],
      ["is_error", dene({ ...basariMesaji(), is_error: true } as SDKResultMessage), "ajan çıktısı geçersiz (metin): ajan hata ile bitti"],
      ["çıktı yok", dene({ ...basariMesaji(), structured_output: undefined } as SDKResultMessage), "ajan çıktısı geçersiz (metin): yapılandırılmış çıktı yok"],
    ];
    for (const [ad, h, ileti] of t) expect((h as Error).message, ad).toBe(ileti);
    expect(dene(hataMesaji("error_max_turns"))).toBeInstanceOf(AjanSinirHatasi);
    expect((dene(hataMesaji("error_max_turns")) as AjanSinirHatasi).tur).toBe("tur");
    expect((dene(hataMesaji("error_max_budget_usd")) as AjanSinirHatasi).tur).toBe("butce");
    expect(dene(undefined)).toBeInstanceOf(AjanCiktiHatasi);
  });

  it("giriş gerekli: success ve hata alt türleri", () => {
    const s = { ...basariMesaji(), structured_output: undefined, result: "Not logged in · Please run /login" } as SDKResultMessage;
    expect(dene(s)).toBeInstanceOf(AjanGirisHatasi);
    expect(dene(hataMesaji("error_during_execution", ["Please run /login"]))).toBeInstanceOf(AjanGirisHatasi);
    expect(dene(hataMesaji("error_max_turns", ["Not logged in"]))).toBeInstanceOf(AjanGirisHatasi);
    expect((dene(s) as Error).message).toBe("giriş gerekli: jetonu yenile (arayuz/README.md, claude setup-token)");
    expect((dene(s) as Error).cause).toBeUndefined();
  });

  it("geçerli çıktı varken result metnindeki /login giriş hatası sayılmaz (I2)", () => {
    const s = { ...basariMesaji({ x: "a" }), result: "bkz https://forum.example.com/login Not logged in" } as SDKResultMessage;
    expect(dene(s)).toEqual({ cikti: { x: "a" }, oturum: "s9" });
    // çıktı yoksa ya da is_error ise giriş denetimi sürer
    expect(dene({ ...s, structured_output: undefined } as SDKResultMessage)).toBeInstanceOf(AjanGirisHatasi);
    expect(dene({ ...s, is_error: true } as SDKResultMessage)).toBeInstanceOf(AjanGirisHatasi);
  });

  it("şemaya uymayan: yol var, ajan değeri yok", () => {
    const h = dene(basariMesaji({ x: 5, y: "ZEHIR" })) as Error;
    expect(h).toBeInstanceOf(AjanCiktiHatasi);
    expect(h.message).toContain("x:");
    expect(h.message).not.toContain("ZEHIR");
    expect(h.message).not.toContain("5");
  });

  it("başarı", () => {
    expect(dene(basariMesaji({ x: "a" }))).toEqual({ cikti: { x: "a" }, oturum: "s9" });
  });
});

describe("calistir", () => {
  it("basari: sonuç döner, koşu dizini silinir", async () => {
    const { sonuc } = calistir({ mesajlar: [basariMesaji()] });
    expect(await sonuc).toEqual({ cikti: { x: "tamam" }, oturum: "s9" });
    expect(geciciKalan()).toEqual([]);
  });

  it("araştırmanın dizi çıktısını StructuredOutput nesnesinden açar", async () => {
    const f = sahteSorgu({ mesajlar: [basariMesaji({ sonuc: ["olgu"] })] });
    const bag = bagimlilik({ sorgu: f.sorgu });
    const sonuc = await new GercekAjan(bag).calistir({ ...istek(), asama: "pa_arastirma", okunur: [],
      sema: z.array(z.string()) });
    expect(sonuc.cikti).toEqual(["olgu"]);
    expect(f.gorulen.options?.outputFormat).toMatchObject({ type: "json_schema",
      schema: { type: "object", required: ["sonuc"], properties: { sonuc: { type: "array" } } } });
  });

  it("araç olayları: izinli ad, değilse ?", async () => {
    const ass = (ad: string) => ({ type: "assistant", message: { content: [{ type: "tool_use", name: ad }, { type: "text", text: "ZEHIR" }] } }) as unknown as SDKMessage;
    const i = istek();
    const { sonuc } = calistir({ mesajlar: [ass("Read"), ass("Bash"), basariMesaji()] }, bagimlilik(), i);
    await sonuc;
    expect(i.olaylar).toEqual(["ajan aracı: Read", "ajan aracı: ?"]);
    const j = istek();
    await calistir({ mesajlar: [ass("StructuredOutput"), basariMesaji()] }, bagimlilik(), j).sonuc;
    expect(j.olaylar).toEqual(["ajan aracı: StructuredOutput"]);
  });

  it("hata_iletisi_sabit_jeton_yok", async () => {
    const i = istek();
    const { sonuc } = calistir({ firlat: new Error(`boom ${JETON} ajan-metni`), stderr: JETON }, bagimlilik(), i);
    const h = (await sonucuBekleme(sonuc)) as Error;
    expect(h).toBeInstanceOf(AjanCiktiHatasi);
    expect(h.message).toBe("ajan çıktısı geçersiz (metin): ajan süreci beklenmedik biçimde bitti");
    expect(h.message).not.toContain(JETON);
    expect(h.message).not.toContain("ajan-metni");
    expect(h.cause).toBeUndefined();
    expect(i.olaylar.join("\n")).not.toContain(JETON);
  });

  it("kanca_kararlari", async () => {
    const i = istek();
    const { gorulen, sonuc } = calistir(
      {
        kanca: [
          { arac: "Read", girdi: { file_path: d("is", "is.json") } },
          { arac: "Read", girdi: { file_path: "/etc/passwd" } },
          { arac: "Bash", girdi: { command: "ls" } },
          { arac: "Read", girdi: null },
          { arac: "Grep", girdi: { get path() { throw new Error("patla"); } } },
          { arac: "StructuredOutput", girdi: { x: "tamam" } },
          { arac: "StructuredOutputX", girdi: { x: "tamam" } },
        ],
        mesajlar: [basariMesaji()],
      },
      bagimlilik(),
      i,
    );
    await sonuc;
    const ret = { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: RET_NEDENI } };
    expect(gorulen.kancaKararlari).toEqual([{}, ret, ret, ret, ret, {}, ret]);
    expect(i.olaylar.filter((o) => o === "ajan izin dışı bir yolu denedi")).toHaveLength(5);
  });

  it("istem_yok", async () => {
    fs.rmSync(d("istemler", "kurgu_bak.md"));
    const bag = bagimlilik();
    const f = sahteSorgu({ surec: { komut: KABUK, argv: UZUN }, bekle: "abort" });
    const h = await sonucuBekleme(new GercekAjan({ ...bag, sorgu: f.sorgu }).calistir(istek({ asama: "kurgu_bak" })));
    expect(h?.message).toBe("istem okunamadı: kurgu_bak");
    expect(f.gorulen.pgid).toBeUndefined();
    expect(geciciKalan()).toEqual([]);
  });

  it("ön iptal: AbortError, sorgu çağrılmaz", async () => {
    const ac = new AbortController();
    ac.abort();
    const f = sahteSorgu({});
    const h = await sonucuBekleme(new GercekAjan({ ...bagimlilik(), sorgu: f.sorgu }).calistir(istek({ sinyal: ac.signal })));
    expect(h?.name).toBe("AbortError");
    expect(f.gorulen.options).toBeUndefined();
  });

  it("yasak_ortam: process.env yayılmaz, yasak anahtar spawner'da fırlar ve değer sızmaz", async () => {
    process.env.CARTESIA_API_KEY = "cartesia-GIZLI";
    try {
      const f = sahteSorgu({ mesajlar: [basariMesaji()] });
      await new GercekAjan({ ...bagimlilik(), sorgu: f.sorgu }).calistir(istek());
      expect("CARTESIA_API_KEY" in f.gorulen.options!.env!).toBe(false);
    } finally {
      delete process.env.CARTESIA_API_KEY;
    }
    // SDK'nın verdiği env'de yasak anahtar varsa spawner reddeder; ileti değeri içermez.
    const f = sahteSorgu({ surec: { komut: KABUK, argv: ["-c", "exit 0"] } });
    const sorgu: typeof f.sorgu = (p) => {
      const o = p.options;
      const asil = o.spawnClaudeCodeProcess!;
      o.spawnClaudeCodeProcess = (s) => asil({ ...s, env: { ...s.env, CARTESIA_API_KEY: "cartesia-GIZLI" } });
      return f.sorgu({ ...p, options: o });
    };
    const h = await sonucuBekleme(new GercekAjan({ ...bagimlilik(), sorgu }).calistir(istek()));
    expect(f.gorulen.spawnHatasi?.message).toContain("CARTESIA_API_KEY");
    expect(f.gorulen.spawnHatasi?.message).not.toContain("GIZLI");
    expect(h?.message).not.toContain("GIZLI");
    expect(f.gorulen.pgid).toBeUndefined();
  });

  it("spawner_komut_denetimi", async () => {
    const f = sahteSorgu({ surec: { komut: "/bin/bash", argv: ["-c", "exit 0"] } });
    const h = await sonucuBekleme(new GercekAjan({ ...bagimlilik(), sorgu: f.sorgu }).calistir(istek()));
    expect(h).toBeInstanceOf(AjanCiktiHatasi);
    expect(f.gorulen.pgid).toBeUndefined();
    expect(f.gorulen.spawnHatasi).toBeDefined();
    expect(geciciKalan()).toEqual([]);
  });

  it("profil_yazilir_bos: ajan taslağa yazamaz, ajan evi yazılır", async () => {
    fs.mkdirSync(d("is", "taslak"), { recursive: true });
    const i = istek({ asama: "kurgu", okunur: [d("is", "is.json"), d("is", "taslak")] });
    const bag = bagimlilik({ cliYolu: KABUK, ekCalistirilabilir: ["/usr/bin/touch"] });
    const argv = ["-c", `/usr/bin/touch ${d("is", "taslak", "x")}; /usr/bin/touch ${d("ajanEvi", "y")}`];
    const { gorulen, sonuc } = calistir({ surec: { komut: KABUK, argv }, mesajlar: [basariMesaji({ x: "a" })] }, bag, i);
    await sonucuBekleme(sonuc);
    izle(gorulen);
    expect(fs.existsSync(d("is", "taslak", "x"))).toBe(false);
    expect(fs.existsSync(d("ajanEvi", "y"))).toBe(true);
  });
});

describe("süreç grubu kapanışı", () => {
  const uzun = (ek: Partial<SahteSenaryo> = {}): SahteSenaryo => ({ surec: { komut: KABUK, argv: UZUN }, bekle: "abort", ...ek });

  it("iptal_aborterror ve iptal_grubu_bosaltir", async () => {
    const ac = new AbortController();
    const i = istek({ sinyal: ac.signal });
    const { gorulen, sonuc } = calistir(uzun(), bagimlilik(), i);
    await kosulBekle(() => gorulen.pgid !== undefined && grupYasiyor(gorulen.pgid));
    izle(gorulen);
    expect(gorulen.pgid).toBeDefined();
    expect(grupYasiyor(gorulen.pgid!)).toBe(true);
    ac.abort();
    const h = await sonucuBekleme(sonuc);
    expect(h?.name).toBe("AbortError");
    expect(h?.message).toBe("istek iptal edildi");
    expect(grupYasiyor(gorulen.pgid!)).toBe(false);
    expect(geciciKalan()).toEqual([]);
  }, 15000);

  it("sure_asimi_sinir_hatasi ve sure_asimi_grubu_bosaltir", async () => {
    const bag = bagimlilik();
    bag.sinirlar.metin.sure_sn = 1;
    const { gorulen, sonuc } = calistir(uzun(), bag);
    const h = await sonucuBekleme(sonuc);
    izle(gorulen);
    expect(h).toBeInstanceOf(AjanSinirHatasi);
    expect(h?.message).toBe("ajan süre sınırını aştı (metin)");
    expect(grupYasiyor(gorulen.pgid!)).toBe(false);
    expect(geciciKalan()).toEqual([]);
  }, 15000);

  it("kacan_grup_kilitler", async () => {
    const bag = bagimlilik({ sonlandir: async () => false });
    const { gorulen, sonuc } = calistir(uzun({ bekle: 200, firlat: new Error("baska hata") }), bag);
    const h = await sonucuBekleme(sonuc);
    izle(gorulen);
    expect(h).toBeInstanceOf(AjanKactiHatasi);
    expect(h?.message).toBe("ajan süreci sonlanmadı; sunucu kilitlendi");
    expect(bag.kilitler).toEqual(["ajan süreci sonlanmadı"]);
    expect(geciciKalan()).toEqual([]);
    expect(grupYasiyor(gorulen.pgid!)).toBe(true);
    process.kill(-gorulen.pgid!, "SIGKILL");
  }, 15000);
});

describe("kapanış sırası ve artık ajan", () => {
  const uzun = (ek: Partial<SahteSenaryo> = {}): SahteSenaryo => ({ surec: { komut: KABUK, argv: UZUN }, bekle: "abort", ...ek });

  it("kilitle_koşu_dizini_silinmeden_once: abort, grup, kilitle, sonra rm", async () => {
    const sira: string[] = [];
    let kilitteDizinVar: boolean | null = null;
    const bag = bagimlilik({
      sonlandir: async () => {
        sira.push("sonlandir");
        return false;
      },
      kilitle: () => {
        sira.push("kilitle");
        kilitteDizinVar = geciciKalan().length === 1;
      },
    });
    const { gorulen, sonuc } = calistir(uzun({ bekle: 200, firlat: new Error("x") }), bag);
    const h = await sonucuBekleme(sonuc);
    izle(gorulen);
    expect(h).toBeInstanceOf(AjanKactiHatasi);
    expect(sira).toEqual(["sonlandir", "kilitle"]);
    expect(kilitteDizinVar).toBe(true);
    expect(geciciKalan()).toEqual([]);
    process.kill(-gorulen.pgid!, "SIGKILL");
  }, 15000);

  it("calisan_ajan_kaydi: spawn'da ajan evinin DIŞINA yazılır (0600/0700), grup boşalınca silinir", async () => {
    const ac = new AbortController();
    const { gorulen, sonuc } = calistir(uzun(), bagimlilik(), istek({ sinyal: ac.signal }));
    await kosulBekle(() => gorulen.pgid !== undefined && fs.existsSync(kayitYolu(EV(), ISLER())));
    izle(gorulen);
    const gercekBaslangic = execFileSync("/bin/ps", ["-o", "lstart=", "-p", String(gorulen.pgid)], { encoding: "utf8", env: { LC_ALL: "C", TZ: "UTC" } }).trim();
    expect(JSON.parse(fs.readFileSync(kayitYolu(EV(), ISLER()), "utf8"))).toEqual({ pgid: gorulen.pgid, baslangic: gercekBaslangic });
    expect(fs.statSync(kayitYolu(EV(), ISLER())).mode & 0o777).toBe(0o600);
    expect(fs.statSync(kayitDizini(EV())).mode & 0o777).toBe(0o700);
    expect(kayitYolu(EV(), ISLER())).toBe(path.join(EV(), "Library", "Application Support", "shorts-studyo-kayit", `${createHash("sha256").update(fs.realpathSync(ISLER())).digest("hex").slice(0, 16)}.json`));
    expect(fs.readdirSync(d("ajanEvi")).filter((x) => x.includes("calisan"))).toEqual([]);
    ac.abort();
    await sonucuBekleme(sonuc);
    expect(fs.existsSync(kayitYolu(EV(), ISLER()))).toBe(false);
  }, 15000);

  it("calisan_ajan_kaydi: grup kaçtıysa kayıt kalır (bir sonraki açılış temizler)", async () => {
    const { gorulen, sonuc } = calistir(uzun({ bekle: 200, firlat: new Error("x") }), bagimlilik({ sonlandir: async () => false }));
    await sonucuBekleme(sonuc);
    izle(gorulen);
    expect(fs.existsSync(kayitYolu(EV(), ISLER()))).toBe(true);
    process.kill(-gorulen.pgid!, "SIGKILL");
  }, 15000);

  it("calisan_ajan_kaydi: başlangıç zamanı okunamazsa kayıt yazılmaz", async () => {
    const { gorulen, sonuc } = calistir(uzun({ bekle: 200, firlat: new Error("x") }), bagimlilik({ baslangicOku: () => null }));
    await sonucuBekleme(sonuc);
    izle(gorulen);
    expect(fs.existsSync(kayitYolu(EV(), ISLER()))).toBe(false);
  }, 15000);

  it("sandbox: kayıt dizini ajan sürecinden okunamaz ve yazılamaz", async () => {
    const kd = kayitDizini(EV());
    const bag = bagimlilik({ cliYolu: KABUK, ekCalistirilabilir: ["/usr/bin/touch", "/bin/cat", "/bin/ls"] });
    const argv = [
      "-c",
      `/bin/cat ${kayitYolu(EV(), ISLER())} > ${d("ajanEvi", "sizinti")} 2>/dev/null; ` +
        `/bin/ls ${kd} > ${d("ajanEvi", "liste")} 2>/dev/null; ` +
        `/usr/bin/touch ${path.join(kd, "yazildi")} 2>/dev/null; ` +
        `echo X > ${kayitYolu(EV(), ISLER())} 2>/dev/null; ` +
        `/usr/bin/touch ${d("ajanEvi", "tamam")}`,
    ];
    let icerik: string | null = null;
    const bagKosul = { ...bag, sonlandir: async () => true };
    const f = sahteSorgu({ surec: { komut: KABUK, argv }, mesajlar: [basariMesaji({ x: "a" })], bekle: 3000 });
    const p = new GercekAjan({ ...bagKosul, sorgu: f.sorgu }).calistir(istek());
    await kosulBekle(() => fs.existsSync(d("ajanEvi", "tamam")), 10_000); // süreç denemelerini bitirdi; ajan henüz bitmedi (bekle: 3000)
    try {
      icerik = fs.readFileSync(kayitYolu(EV(), ISLER()), "utf8");
    } catch {
      /* henüz yok */
    }
    await sonucuBekleme(p);
    izle(f.gorulen);
    expect(fs.existsSync(d("ajanEvi", "tamam"))).toBe(true); // süreç gerçekten koştu
    expect(fs.readFileSync(d("ajanEvi", "sizinti"), "utf8")).toBe("");
    expect(fs.readFileSync(d("ajanEvi", "liste"), "utf8")).toBe("");
    expect(fs.existsSync(path.join(kd, "yazildi"))).toBe(false);
    expect(icerik === null || !icerik.startsWith("X")).toBe(true);
  }, 15000);

  it("baslangicOku: ortamın TZ/yerel ayarından bağımsızdır (LC_ALL=C, TZ=UTC)", () => {
    const eskiTz = process.env.TZ;
    process.env.TZ = "Asia/Tokyo";
    try {
      const beklenen = execFileSync("/bin/ps", ["-o", "lstart=", "-p", String(process.pid)], { encoding: "utf8", env: { LC_ALL: "C", TZ: "UTC" } }).trim();
      expect(baslangicOku(process.pid)).toBe(beklenen);
    } finally {
      if (eskiTz === undefined) delete process.env.TZ;
      else process.env.TZ = eskiTz;
    }
  });

  describe("ajan evi doğrulaması (N1)", () => {
    const SABIT = "ajan evi güvenli değil";
    const reddedilir = async (bag: ReturnType<typeof bagimlilik>) => {
      const f = sahteSorgu({ mesajlar: [basariMesaji({ x: "a" })] });
      const h = await sonucuBekleme(new GercekAjan({ ...bag, sorgu: f.sorgu }).calistir(istek()));
      expect(h?.message).toBe(SABIT);
      expect(f.gorulen.prompt, "hiçbir şey başlatılmadı").toBeUndefined();
      expect(geciciKalan()).toEqual([]);
    };

    it("ajan evi sembolik bağ: reddedilir, hedef değişmez", async () => {
      fs.rmSync(d("ajanEvi"), { recursive: true });
      fs.mkdirSync(d("hedef"), { mode: 0o755 });
      fs.symlinkSync(d("hedef"), d("ajanEvi"));
      await reddedilir(bagimlilik());
      expect(fs.readdirSync(d("hedef"))).toEqual([]);
    });

    it("ajanEvi/claude sembolik bağ: reddedilir, hedefe chmod/mkdir yapılmaz", async () => {
      fs.mkdirSync(d("hedef"), { mode: 0o755 });
      fs.symlinkSync(d("hedef"), d("ajanEvi", "claude"));
      await reddedilir(bagimlilik());
      expect(fs.statSync(d("hedef")).mode & 0o777).toBe(0o755);
    });

    it("grup/diğer yazabilir dizin ya da dizin olmayan: reddedilir, mod değişmez", async () => {
      fs.chmodSync(d("ajanEvi"), 0o775);
      await reddedilir(bagimlilik());
      expect(fs.statSync(d("ajanEvi")).mode & 0o777).toBe(0o775);
      fs.chmodSync(d("ajanEvi"), 0o755);
      fs.rmSync(d("ajanEvi"), { recursive: true });
      fs.writeFileSync(d("ajanEvi"), "dosya");
      await reddedilir(bagimlilik());
    });

    it("eksikse 0700 ile oluşturulur (ajanEvi ve claude)", async () => {
      fs.rmSync(d("ajanEvi"), { recursive: true });
      const f = sahteSorgu({ mesajlar: [basariMesaji({ x: "a" })] });
      await new GercekAjan({ ...bagimlilik(), sorgu: f.sorgu }).calistir(istek());
      expect(fs.statSync(d("ajanEvi")).mode & 0o777).toBe(0o700);
      expect(fs.statSync(d("ajanEvi", "claude")).mode & 0o777).toBe(0o700);
    });

    it("ajan evi köküne yer değiştirme/bağ denemesi sandbox'ta başarısız olur; claude da korunur", async () => {
      const bag = bagimlilik({ cliYolu: KABUK, ekCalistirilabilir: ["/bin/mv", "/bin/ln", "/bin/rmdir", "/usr/bin/touch"] });
      const argv = [
        "-c",
        `/bin/mv ${d("ajanEvi")} ${d("gecici", "eski")} 2>/dev/null && /bin/ln -s ${d("ev")} ${d("ajanEvi")} 2>/dev/null; ` +
          `/bin/mv ${d("ajanEvi", "claude")} ${d("ajanEvi", "claude2")} 2>/dev/null; /bin/rmdir ${d("ajanEvi", "claude")} 2>/dev/null; ` +
          `/usr/bin/touch ${d("ajanEvi", "tamam")}`,
      ];
      const { gorulen, sonuc } = calistir({ surec: { komut: KABUK, argv }, mesajlar: [basariMesaji({ x: "a" })] }, bag);
      await sonucuBekleme(sonuc);
      izle(gorulen);
      expect(fs.lstatSync(d("ajanEvi")).isDirectory()).toBe(true);
      expect(fs.existsSync(d("ajanEvi", "tamam"))).toBe(true);
      expect(fs.existsSync(d("ajanEvi", "claude"))).toBe(true);
      expect(fs.existsSync(d("ajanEvi", "claude2"))).toBe(false);
    }, 15000);

    it("koşu dizini silinirken içindeki sembolik bağ izlenmez", async () => {
      fs.mkdirSync(d("hedef"));
      fs.writeFileSync(d("hedef", "kal"), "x");
      const bag = bagimlilik({ cliYolu: KABUK, ekCalistirilabilir: ["/bin/ln"] });
      // koşu dizini adı bilinmez: tmp ve cwd'nin üst dizininde (TMPDIR) bağ kurulur
      const argv = ["-c", `/bin/ln -s ${d("hedef")} "$TMPDIR/bag"; /bin/ln -s ${d("hedef")} bag2`];
      const { gorulen, sonuc } = calistir({ surec: { komut: KABUK, argv }, mesajlar: [basariMesaji({ x: "a" })] }, bag);
      await sonucuBekleme(sonuc);
      izle(gorulen);
      expect(fs.readFileSync(d("hedef", "kal"), "utf8")).toBe("x");
      expect(geciciKalan()).toEqual([]);
    }, 15000);
  });

  describe("artikAjaniTemizle", () => {
    const BASLANGIC = "Wed Nov 25 01:00:00 2026";
    const CLI = "/x/claude";
    const SB = `/usr/bin/sandbox-exec -p (version 1)\\012(allow default)\\012(deny file-read* (literal "/a b/.claude.json"))\\012 ${CLI} --foo`;
    const temizle = (ek: Partial<Parameters<typeof artikAjaniTemizle>[0]> = {}) => {
      const oldurulen: number[] = [];
      const r = artikAjaniTemizle({
        ev: EV(),
        isler: ISLER(),
        cliYolu: CLI,
        yasiyor: () => true,
        psOku: () => ({ komut: `${CLI} --foo`, baslangic: BASLANGIC }),
        oldur: (p) => void oldurulen.push(p),
        ...ek,
      });
      return { r, oldurulen };
    };
    const yaz = (kayit: unknown) => {
      fs.mkdirSync(kayitDizini(EV()), { recursive: true, mode: 0o700 });
      fs.writeFileSync(kayitYolu(EV(), ISLER()), typeof kayit === "string" ? kayit : JSON.stringify(kayit));
    };
    const dogru = { pgid: 4242, baslangic: BASLANGIC };

    it("dürüst kayıt: komut doğrudan CLI ise öldürür, kaydı siler", () => {
      yaz(dogru);
      const { r, oldurulen } = temizle();
      expect(r).toEqual({ oldurulen: 4242 });
      expect(oldurulen).toEqual([4242]);
      expect(fs.existsSync(kayitYolu(EV(), ISLER()))).toBe(false);
    });

    it("dürüst kayıt: exec öncesi sandbox-exec -p <profil> <cli> biçimini de tanır", () => {
      yaz(dogru);
      const { oldurulen } = temizle({ psOku: () => ({ komut: SB, baslangic: BASLANGIC }) });
      expect(oldurulen).toEqual([4242]);
    });

    it("kayıtla oynanmış ya da şüpheli durum: hiçbir şey öldürmez, kayıt silinir", () => {
      const kotu: [string, unknown, Partial<Parameters<typeof artikAjaniTemizle>[0]>][] = [
        ["grup ölü", dogru, { yasiyor: () => false }],
        ["başka komut", dogru, { psOku: () => ({ komut: "/usr/bin/vim", baslangic: BASLANGIC }) }],
        ["cliYolu yalnız argüman", dogru, { psOku: () => ({ komut: `/usr/bin/vim ${CLI}`, baslangic: BASLANGIC }) }],
        ["önek yol", dogru, { psOku: () => ({ komut: `/y${CLI} --foo`, baslangic: BASLANGIC }) }],
        ["sonek ad", dogru, { psOku: () => ({ komut: `${CLI}-evil --foo`, baslangic: BASLANGIC }) }],
        ["sandbox-exec ama başka ikili", dogru, { psOku: () => ({ komut: `/usr/bin/sandbox-exec -p (version 1)\\012 /usr/bin/vim ${CLI}`, baslangic: BASLANGIC }) }],
        ["sandbox-exec olmayan önek", dogru, { psOku: () => ({ komut: `/tmp/sandbox-exec -p (version 1)\\012 ${CLI}`, baslangic: BASLANGIC }) }],
        ["başlangıç farklı (pgid yeniden kullanıldı)", dogru, { psOku: () => ({ komut: `${CLI} --foo`, baslangic: "Wed Nov 25 02:00:00 2026" }) }],
        ["kayıtta başlangıç yok", { pgid: 4242 }, {}],
        ["kayıttaki başlangıç boş", { pgid: 4242, baslangic: "" }, {}],
        ["pgid 1", { pgid: 1, baslangic: BASLANGIC }, {}],
        ["pgid 0", { pgid: 0, baslangic: BASLANGIC }, {}],
        ["pgid negatif", { pgid: -4242, baslangic: BASLANGIC }, {}],
        ["pgid kesirli", { pgid: 42.5, baslangic: BASLANGIC }, {}],
        ["pgid güvenli tamsayı değil", { pgid: 2 ** 60, baslangic: BASLANGIC }, {}],
        ["pgid dizge", { pgid: "4242", baslangic: BASLANGIC }, {}],
        ["kayıt dizi", [4242], {}],
        ["kayıt null", null, {}],
        ["bozuk JSON", "{bozuk", {}],
        ["kayıttaki cliYolu '/' (eski biçim)", { pgid: 4242, cliYolu: "/", baslangic: BASLANGIC }, { psOku: () => ({ komut: "/usr/bin/vim", baslangic: BASLANGIC }) }],
      ];
      for (const [ad, kayit, ek] of kotu) {
        yaz(kayit);
        const { r, oldurulen } = temizle(ek);
        expect(oldurulen, ad).toEqual([]);
        expect(r, ad).toEqual({ oldurulen: null });
        expect(fs.existsSync(kayitYolu(EV(), ISLER())), ad).toBe(false);
      }
    });

    it("grup yaşıyor ama lideri okunamıyor: öldürmez, uyarı yazar, kaydı korur", () => {
      yaz(dogru);
      const uyarilar: string[] = [];
      const { r, oldurulen } = temizle({ psOku: () => null, uyar: (m) => void uyarilar.push(m) });
      expect(oldurulen).toEqual([]);
      expect(r).toEqual({ oldurulen: null });
      expect(uyarilar).toHaveLength(1);
      expect(uyarilar[0]).toContain("4242");
      expect(fs.existsSync(kayitYolu(EV(), ISLER()))).toBe(true);
    });

    describe("öksüz seslendir (tur: bekle)", () => {
      const MS = "/depo/motor.sh";
      const taban = () => ({
        ev: EV(),
        isler: ISLER(),
        komutDogru: (c: string) => komutMotorMu(c, MS),
        psOku: () => ({ komut: `bash ${MS} seslendir is1`, baslangic: BASLANGIC }),
        uyar: () => undefined,
      });
      const kayit = () => kayitYaz({ ev: EV(), isler: ISLER(), pgid: 6262, baslangic: BASLANGIC, tur: "bekle" });

      it("kayıt ayrı dosyadadır; doğrulanmış yaşayan grup 'var' sayılır, öldürülmez", () => {
        expect(kayitYolu(EV(), ISLER(), "bekle")).toBe(kayitYolu(EV(), ISLER()).replace(/\.json$/, ".bekle.json"));
        kayit();
        expect(oksuzSeslendirVarMi({ ...taban(), yasiyor: () => true })).toBe(true);
        // açılışta motor temizliği bekle kaydına dokunmaz
        const oldurulen: number[] = [];
        artikAjaniTemizle({ ev: EV(), isler: ISLER(), tur: "motor", komutDogru: taban().komutDogru, yasiyor: () => true, psOku: taban().psOku, oldur: (p) => void oldurulen.push(p) });
        expect(oldurulen).toEqual([]);
        expect(fs.existsSync(kayitYolu(EV(), ISLER(), "bekle"))).toBe(true);
      });

      it("grup süre içinde biterse beklenir, öldürülmez, kayıt silinir", async () => {
        kayit();
        let say = 0;
        const oldurulen: number[] = [];
        let t = 0;
        const r = await oksuzSeslendirBitsin({ ...taban(), yasiyor: () => ++say < 4, oldur: (p) => void oldurulen.push(p), sinirMs: 200_000, simdi: () => t, uyu: async (ms) => void (t += ms) });
        expect(r).toBe("bitti");
        expect(oldurulen).toEqual([]);
        expect(t).toBeGreaterThan(0);
        expect(fs.existsSync(kayitYolu(EV(), ISLER(), "bekle"))).toBe(false);
      });

      it("süre dolarsa doğrulamalı öldürme uygulanır ve kayıt silinir", async () => {
        kayit();
        const oldurulen: number[] = [];
        let t = 0;
        const r = await oksuzSeslendirBitsin({ ...taban(), yasiyor: () => true, oldur: (p) => void oldurulen.push(p), sinirMs: 200_000, simdi: () => t, uyu: async (ms) => void (t += ms) });
        expect(r).toBe("zaman_asimi");
        expect(oldurulen).toEqual([6262]);
        expect(t).toBeGreaterThanOrEqual(200_000);
        expect(fs.existsSync(kayitYolu(EV(), ISLER(), "bekle"))).toBe(false);
      });

      it("grup yaşıyor ama ps okuyamıyor (lider ölü): beklenir, öldürülmez, kayıt silinmez; sinyal gelince bekleme kesilir", async () => {
        kayit();
        expect(oksuzSeslendirVarMi({ ...taban(), yasiyor: () => true, psOku: () => null })).toBe(true);
        const oldurulen: number[] = [];
        const ac = new AbortController();
        let say = 0;
        const r = await oksuzSeslendirBitsin({
          ...taban(),
          yasiyor: () => true,
          psOku: () => null,
          oldur: (p) => void oldurulen.push(p),
          sinyal: ac.signal,
          uyu: async () => {
            if (++say === 2) ac.abort();
          },
        });
        expect(r).toBe("zaman_asimi");
        expect(oldurulen).toEqual([]);
        expect(fs.existsSync(kayitYolu(EV(), ISLER(), "bekle"))).toBe(true);
        // başlangıç uyuşmazsa grup bizim değildir
        expect(oksuzSeslendirVarMi({ ...taban(), yasiyor: () => true, psOku: () => ({ komut: `bash ${MS} x`, baslangic: "başka" }) })).toBe(false);
      });

      it("doğrulanamayan grup (başka komut) beklenmez ve öldürülmez; kayıt yok/eski ise 'yok'", async () => {
        kayit();
        const oldurulen: number[] = [];
        const r = await oksuzSeslendirBitsin({ ...taban(), yasiyor: () => true, psOku: () => ({ komut: "/usr/bin/vim", baslangic: BASLANGIC }), oldur: (p) => void oldurulen.push(p) });
        expect(r).toBe("yok");
        expect(oldurulen).toEqual([]);
        expect(fs.existsSync(kayitYolu(EV(), ISLER(), "bekle"))).toBe(false);
        expect(await oksuzSeslendirBitsin({ ...taban(), yasiyor: () => true })).toBe("yok");
      });
    });

    describe("motor süreç grubu kaydı (tur: motor)", () => {
      const MS = "/depo/motor.sh";
      const motorTemizle = (ek: Partial<Parameters<typeof artikAjaniTemizle>[0]> = {}) => {
        const oldurulen: number[] = [];
        const r = artikAjaniTemizle({
          ev: EV(),
          isler: ISLER(),
          tur: "motor",
          komutDogru: (c) => komutMotorMu(c, MS),
          yasiyor: () => true,
          psOku: () => ({ komut: `bash ${MS} topla is1 a--b`, baslangic: BASLANGIC }),
          oldur: (p) => void oldurulen.push(p),
          ...ek,
        });
        return { r, oldurulen };
      };

      it("motor kaydı ajan kaydından ayrı dosyadadır; yazım ve silme birbirine dokunmaz", () => {
        expect(kayitYolu(EV(), ISLER(), "motor")).not.toBe(kayitYolu(EV(), ISLER()));
        expect(kayitYolu(EV(), ISLER(), "motor")).toBe(kayitYolu(EV(), ISLER()).replace(/\.json$/, ".motor.json"));
        kayitYaz({ ev: EV(), isler: ISLER(), pgid: 4242, baslangic: BASLANGIC });
        kayitYaz({ ev: EV(), isler: ISLER(), pgid: 4343, baslangic: BASLANGIC, tur: "motor" });
        kayitSil(EV(), ISLER(), "motor");
        expect(fs.existsSync(kayitYolu(EV(), ISLER(), "motor"))).toBe(false);
        expect(JSON.parse(fs.readFileSync(kayitYolu(EV(), ISLER()), "utf8")).pgid).toBe(4242);
      });

      it.each(["motor", "bekle"] as const)("%s kaydını yalnız eşleşen süreç grubu silebilir", (tur) => {
        const yol = kayitYolu(EV(), ISLER(), tur);
        kayitYaz({ ev: EV(), isler: ISLER(), pgid: 4242, baslangic: BASLANGIC, tur });
        kayitYaz({ ev: EV(), isler: ISLER(), pgid: 5151, baslangic: BASLANGIC, tur });

        kayitSil(EV(), ISLER(), tur, 4242);
        expect(JSON.parse(fs.readFileSync(yol, "utf8")).pgid).toBe(5151);

        kayitSil(EV(), ISLER(), tur, 5151);
        expect(fs.existsSync(yol)).toBe(false);
      });

      it("doğrulanmış motor grubu öldürülür (bash <motor.sh> ... ve doğrudan <motor.sh>), kayıt silinir; ajan kaydına dokunulmaz", () => {
        kayitYaz({ ev: EV(), isler: ISLER(), pgid: 4242, baslangic: BASLANGIC });
        yaz(dogru);
        kayitYaz({ ev: EV(), isler: ISLER(), pgid: 5151, baslangic: BASLANGIC, tur: "motor" });
        const { r, oldurulen } = motorTemizle();
        expect(r).toEqual({ oldurulen: 5151 });
        expect(oldurulen).toEqual([5151]);
        expect(fs.existsSync(kayitYolu(EV(), ISLER(), "motor"))).toBe(false);
        expect(fs.existsSync(kayitYolu(EV(), ISLER()))).toBe(true);
        kayitYaz({ ev: EV(), isler: ISLER(), pgid: 5151, baslangic: BASLANGIC, tur: "motor" });
        expect(motorTemizle({ psOku: () => ({ komut: `${MS} sik is1`, baslangic: BASLANGIC }) }).oldurulen).toEqual([5151]);
      });

      it("şüpheli durumda motor grubu öldürülmez (başka komut, argüman konumu, başlangıç farkı, ölü grup), kayıt silinir", () => {
        const kotu: [string, Partial<Parameters<typeof artikAjaniTemizle>[0]>][] = [
          ["başka komut", { psOku: () => ({ komut: "/usr/bin/vim", baslangic: BASLANGIC }) }],
          ["motor.sh yalnız argüman", { psOku: () => ({ komut: `/usr/bin/vim ${MS}`, baslangic: BASLANGIC }) }],
          ["önek yol", { psOku: () => ({ komut: `bash /x${MS} topla`, baslangic: BASLANGIC }) }],
          ["sonek ad", { psOku: () => ({ komut: `bash ${MS}.evil topla`, baslangic: BASLANGIC }) }],
          ["başlangıç farklı", { psOku: () => ({ komut: `bash ${MS} topla`, baslangic: "Wed Nov 25 02:00:00 2026" }) }],
          ["grup ölü", { yasiyor: () => false }],
        ];
        for (const [ad, ek] of kotu) {
          kayitYaz({ ev: EV(), isler: ISLER(), pgid: 5151, baslangic: BASLANGIC, tur: "motor" });
          const { r, oldurulen } = motorTemizle(ek);
          expect(oldurulen, ad).toEqual([]);
          expect(r, ad).toEqual({ oldurulen: null });
          expect(fs.existsSync(kayitYolu(EV(), ISLER(), "motor")), ad).toBe(false);
        }
      });
    });

    it("kayıt yoksa sessizce hiçbir şey yapmaz", () => {
      const { r, oldurulen } = temizle();
      expect(r).toEqual({ oldurulen: null });
      expect(oldurulen).toEqual([]);
    });

    it("sembolik bağlı kayıt dosyası: öldürmez, yalnız bağ silinir, hedefe dokunulmaz", () => {
      fs.mkdirSync(kayitDizini(EV()), { recursive: true, mode: 0o700 });
      fs.writeFileSync(d("hedef.json"), JSON.stringify(dogru));
      fs.symlinkSync(d("hedef.json"), kayitYolu(EV(), ISLER()));
      const { r, oldurulen } = temizle();
      expect(oldurulen).toEqual([]);
      expect(r).toEqual({ oldurulen: null });
      expect(fs.existsSync(d("hedef.json"))).toBe(true);
      expect(fs.lstatSync(d("hedef.json")).isFile()).toBe(true);
      expect(() => fs.lstatSync(kayitYolu(EV(), ISLER()))).toThrow();
    });

    it("sembolik bağlı kayıt dizini: öldürmez, hedef dizindeki kayda dokunmaz", () => {
      fs.mkdirSync(d("hedefdizin"));
      fs.mkdirSync(path.dirname(kayitDizini(EV())), { recursive: true });
      fs.symlinkSync(d("hedefdizin"), kayitDizini(EV()));
      fs.writeFileSync(path.join(d("hedefdizin"), path.basename(kayitYolu(EV(), ISLER()))), JSON.stringify(dogru));
      const { r, oldurulen } = temizle();
      expect(oldurulen).toEqual([]);
      expect(r).toEqual({ oldurulen: null });
      expect(fs.readdirSync(d("hedefdizin"))).toHaveLength(1);
    });

    it("kayıt yazımı sembolik bağlı dizini reddeder", () => {
      fs.mkdirSync(d("hedefdizin"));
      fs.mkdirSync(path.dirname(kayitDizini(EV())), { recursive: true });
      fs.symlinkSync(d("hedefdizin"), kayitDizini(EV()));
      expect(() => kayitYaz({ ev: EV(), isler: ISLER(), pgid: 4242, baslangic: BASLANGIC })).toThrow();
      expect(fs.readdirSync(d("hedefdizin"))).toEqual([]);
    });

    it("kayıt yazımı sembolik bağlı üst bileşeni (Application Support) reddeder", () => {
      fs.mkdirSync(d("hedefdizin"));
      fs.mkdirSync(path.join(EV(), "Library"), { recursive: true });
      fs.symlinkSync(d("hedefdizin"), path.join(EV(), "Library", "Application Support"));
      expect(() => kayitYaz({ ev: EV(), isler: ISLER(), pgid: 4242, baslangic: BASLANGIC })).toThrow();
      expect(fs.readdirSync(d("hedefdizin"))).toEqual([]);
    });

    it("başka isler kökünün kaydına dokunmaz", () => {
      fs.mkdirSync(d("isler2"));
      yaz(dogru);
      kayitYaz({ ev: EV(), isler: d("isler2"), pgid: 5151, baslangic: BASLANGIC });
      expect(kayitYolu(EV(), d("isler2"))).not.toBe(kayitYolu(EV(), ISLER()));
      const { oldurulen } = temizle();
      expect(oldurulen).toEqual([4242]);
      expect(JSON.parse(fs.readFileSync(kayitYolu(EV(), d("isler2")), "utf8"))).toEqual({ pgid: 5151, baslangic: BASLANGIC });
    });

    it("gerçek ps ve kill: sandbox-exec altındaki gerçek grup öldürülür, yanlış başlangıçla öldürülmez", async () => {
      const profil = "(version 1)\n(allow default)\n";
      const s = kumHavuzundaBaslat(profil, "/bin/sleep", ["600"], { cwd: kok, env: { PATH: "/usr/bin:/bin" } });
      const pgid = s.pid!;
      pgidler.push(pgid);
      try {
        const bas = baslangicOku(pgid);
        expect(bas).not.toBeNull();
        yaz({ pgid, baslangic: "Mon Jan  1 00:00:00 2001" });
        expect(artikAjaniTemizle({ ev: EV(), isler: ISLER(), cliYolu: "/bin/sleep" })).toEqual({ oldurulen: null });
        expect(grupYasiyor(pgid)).toBe(true);
        yaz({ pgid, baslangic: bas });
        expect(artikAjaniTemizle({ ev: EV(), isler: ISLER(), cliYolu: "/bin/sleep" })).toEqual({ oldurulen: pgid });
        await kosulBekle(() => !grupYasiyor(pgid));
        expect(grupYasiyor(pgid)).toBe(false);
      } finally {
        try {
          process.kill(-pgid, "SIGKILL");
        } catch {
          /* zaten yok */
        }
      }
    }, 15000);
  });

  it("oturum_yok: resume başarısızsa sabit AjanOturumYokHatasi (stderr, döngü hatası ya da sonuç metni)", async () => {
    const yok = `No conversation found with session ID: ${U1}`;
    for (const s of [
      { firlat: new Error("Claude Code process exited with code 1"), stderr: yok },
      { firlat: new Error(yok) },
      { mesajlar: [hataMesaji("error_during_execution", [yok])] },
    ] as SahteSenaryo[]) {
      const i = istek({ oturum: U1 });
      const h = (await sonucuBekleme(calistir(s, bagimlilik(), i).sonuc)) as Error;
      expect(h).toBeInstanceOf(AjanOturumYokHatasi);
      expect(h.message).toBe("ajan oturumu bulunamadı");
      expect(h.message).not.toContain(U1);
    }
    // oturum verilmediyse aynı metin oturum hatası sayılmaz
    const h = (await sonucuBekleme(calistir({ firlat: new Error(yok), stderr: yok }, bagimlilik(), istek()).sonuc)) as Error;
    expect(h).toBeInstanceOf(AjanCiktiHatasi);
  });

  it("UUID olmayan kayıtlı oturum (eski sahte kipten kalan sahte-*) CLI'ya hiç gitmez: sabit AjanOturumYokHatasi", async () => {
    for (const eski of ["sahte-konu", "sahte-tur", "s1", "", "3f2b8c1e-9a4d-4e7b-8c55-0a1b2c3d4e5"]) {
      const c = calistir({ mesajlar: [basariMesaji()] }, bagimlilik(), istek({ oturum: eski }));
      const h = (await sonucuBekleme(c.sonuc)) as Error;
      expect(h, eski).toBeInstanceOf(AjanOturumYokHatasi);
      expect(h.message).not.toContain("sahte");
      expect(c.gorulen.options, `sorgu çağrılmadı: ${eski}`).toBeUndefined();
    }
  });
});
