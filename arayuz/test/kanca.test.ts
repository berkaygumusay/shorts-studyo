import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { kelimeAzamiOku, ilkCumleGecer, kelimeSayisi, metinSorunu, oyunBilgisi, type OyunHam } from "../src/kanca.js";

const DEPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
// Parite başka bir bin/ kopyasına karşı da doğrulanabilir (KANCA_BIN=<dizin>).
const BIN = process.env.KANCA_BIN ?? join(DEPO, "bin");

const GTA: OyunHam = { ad: "GTA 6", kisa_ad: "GTA 6", takma_adlar: ["GTA VI"], yayinci: "Rockstar Games" };
const GTA_HAM: OyunHam = { ad: "Grand Theft Auto VI", kisa_ad: "GTA VI", takma_adlar: [], yayinci: null };
const RDR2: OyunHam = { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: ["Red Dead 2"], yayinci: null };
const RDR2_KISA: OyunHam = { ad: "Red Dead Redemption 2", kisa_ad: "RDR2" };
const KESME: OyunHam = { ad: "Assassin's Creed", kisa_ad: "AC", takma_adlar: [], yayinci: null };
const NOKTA: OyunHam = { ad: "S.T.A.L.K.E.R. 2", kisa_ad: "STALKER 2", takma_adlar: ["S.T.A.L.K.E.R."], yayinci: null };
const GTA_THE: OyunHam = { ad: "GTA 6", kisa_ad: "the", takma_adlar: [], yayinci: null };
const GTA_KUCUK: OyunHam = { ad: "gta 6", kisa_ad: "gta 6", takma_adlar: [], yayinci: null };
const GTA_BITISIK: OyunHam = { ad: "GTA6", kisa_ad: "GTA6", takma_adlar: [], yayinci: null };
const GTA_TAKMA: OyunHam = { ad: "GTA 6", kisa_ad: "GTA 6", takma_adlar: ["GTA 6", "", "Vice", "Vice"], yayinci: null };
const GTA_AUTO6: OyunHam = { ad: "Grand Theft Auto 6", kisa_ad: " GTA VI ", takma_adlar: [], yayinci: null };
const TURKCE: OyunHam = { ad: "Çılgın Oyun", kisa_ad: "Çılgın", takma_adlar: [], yayinci: null };

// [metin, oyun]: Python oyun.py ile birebir aynı sonucu vermeli
const VAKALAR: [string, OyunHam | null][] = [
  ["There's a UFO in GTA 6, and it only shows up after 2 AM. Wait for it.", GTA],
  ["There's a UFO in GTA VI, and it hides. Then GTA 6 appears.", GTA],
  ["There's a UFO. It shows up in GTA 6 later.", GTA],
  ["There's a UFO in Grand Theft Auto VI, and it hides.", GTA_HAM],
  ["There's a UFO in Grand Theft Auto VI, and it hides.", GTA],
  ["There's a UFO in GTA VI, and it hides.", GTA_HAM],
  ["There's a UFO in GTA 6, and it hides.", GTA_HAM],
  ["There's a UFO in GTA6, and it hides.", GTA],
  ["There's a UFO in GTA 66, and it hides.", GTA],
  ["There's a UFO in xGTA 6, and it hides.", GTA],
  ["There's a UFO in gta 6, and it hides.", GTA],
  ["There's a UFO in GTA\n6, and it hides.", GTA],
  ["There's a UFO in GTA  6, and it hides.", GTA],
  ["There's a ghost train in RDR2! Wait.", RDR2],
  ["There's a ghost train in Red Dead Redemption 2. Wait for it.", RDR2],
  ["There's a ghost train in Red Dead 2? Maybe.", RDR2],
  ["Look! There's a ghost train in RDR2.", RDR2],
  ["Watch this. There's a ghost train in RDR2.", RDR2],
  ["There's a ghost in Assassin's Creed. Wait.", KESME],
  ["There's a ghost in Assassin’s Creed. Wait.", KESME],
  ["There's a ghost in AssassinsCreed. Wait.", KESME],
  ["There's a ghost in S.T.A.L.K.E.R. 2. Then more.", NOKTA],
  ["There's a ghost in STALKER 2. Then more.", NOKTA],
  ["There's a ghost in S.T.A.L.K.E.R. Then more.", NOKTA],
  ["There's a ghost in Çılgın Oyun. Then more.", TURKCE],
  ["There's a ghost in Çılgınlar. Then more.", TURKCE],
  ["Orada Çılgın bir şey var.", TURKCE],
  ["There's a UFO. Nothing here.", GTA],
  ["  \n There's a UFO in GTA 6.  ", GTA],
  ["", GTA],
  ["There's a UFO in the, and it hides.", GTA_THE],
  ["There's a UFO in GTA 6, and it hides.", GTA_THE],
  ["There's a UFO in gta 6, and it hides.", GTA_KUCUK],
  ["There's a UFO in GTA6, and it hides.", GTA_BITISIK],
  ["There's a UFO in GTA 6, and it hides.", GTA_BITISIK],
  ["There's a UFO in Vice, and it hides.", GTA_TAKMA],
  ["There's a UFO in Grand Theft Auto 6, and it hides.", GTA_AUTO6],
  ["There's a UFO in GTA VI, and it hides.", GTA_AUTO6],
  ["There's a UFO in Grand Theft Auto VI, look.", null],
  ["There's a UFO in grand theft auto vi, look.", null],
  ["There's a UFO in Grand Theft Auto 6, look.", null],
  ["There's a UFO in GTA, look.", null],
  ["There's a UFO in Rockstar, look.", null],
  ["There's a UFO in GTA 6", null],
  ["There's a UFO in GTA VI. Wow.", null],
  ["There's a vampire in Red Dead Redemption 2, at night.", RDR2_KISA],
  ["There's a vampire in RDR2. Yes.", RDR2_KISA],
  ["There's a vampire in GTA 6. Yes.", RDR2_KISA],
  ["There's a UFO in Grand Theft Auto VI, look.", RDR2_KISA],
];

describe("kanca: oyun.py ile eşitlik", () => {
  it("oyun_bilgisi ve ilk_cumle_gecer aynı vaka tablosunda aynı sonucu verir", () => {
    const betik = [
      "import json, sys",
      `sys.path.insert(0, ${JSON.stringify(BIN)})`,
      "import oyun",
      "vakalar = json.load(sys.stdin)",
      "cikti = []",
      "for metin, ham in vakalar:",
      "    o = oyun.oyun_bilgisi({'oyun': ham} if ham is not None else {})",
      "    g, ilk = oyun.ilk_cumle_gecer(metin, o)",
      "    cikti.append({'oyun': o, 'gecer': g, 'ilk': ilk})",
      "print(json.dumps(cikti, ensure_ascii=False))",
    ].join("\n");
    const r = spawnSync("python3", ["-I", "-c", betik], { input: JSON.stringify(VAKALAR), encoding: "utf8", timeout: 30_000 });
    expect(r.status, r.stderr).toBe(0);
    const py = JSON.parse(r.stdout) as { oyun: Record<string, unknown>; gecer: boolean; ilk: string }[];
    expect(py).toHaveLength(VAKALAR.length);
    VAKALAR.forEach(([metin, ham], i) => {
      const o = oyunBilgisi(ham);
      expect(o, `oyun #${i}`).toEqual(py[i]!.oyun);
      const [gecer, ilk] = ilkCumleGecer(metin, o);
      expect({ gecer, ilk }, `#${i}: ${JSON.stringify(metin)}`).toEqual({ gecer: py[i]!.gecer, ilk: py[i]!.ilk });
    });
    // tablo iki sonucu da gerçekten içeriyor
    expect(py.some((x) => x.gecer)).toBe(true);
    expect(py.some((x) => !x.gecer)).toBe(true);
  });
});

describe("metinSorunu", () => {
  it("kabul: oyun adı ilk cümlede, ham GTA yazımı da", () => {
    expect(metinSorunu("There's a UFO in GTA 6, and it hides. More.", GTA)).toBeNull();
  });
  it("resmi tam ad geçer, oyun kimliği korunur", () => {
    expect(metinSorunu("There's a UFO in Grand Theft Auto VI, look.", GTA)).toBeNull();
    expect(metinSorunu("There's a UFO in Grand Theft Auto VI, and it hides.", GTA_HAM)).toBeNull();
    expect(metinSorunu("There's a UFO in GTA VI, and it hides.", GTA_HAM)).toBeNull();
    expect(oyunBilgisi(GTA_HAM)).toEqual(GTA);
  });
  it("tek başına GTA kanca uyarısı verir", () => {
    expect(metinSorunu("There's a UFO in GTA, look.", GTA)).toContain("ilk cümle oyun adını içermiyor");
  });
  it("ilk cümlede ad yoksa Türkçe, ne yapılacağını söyleyen ileti", () => {
    const m = metinSorunu("There's a UFO. It is in GTA 6.", GTA)!;
    expect(m).toContain("ilk cümle oyun adını içermiyor");
    expect(m).toContain("GTA 6");
    expect(m).toContain("kalıbında yaz");
  });
  it("206 kelime geçer, 207 reddedilir (59 × 3,5 aşağı yuvarlanır); ayar.json hedef_wps tavanı belirler", () => {
    const giris = "There's a UFO in GTA 6,";
    const gövde = (n: number) => `${giris} ${Array(n - 6).fill("word").join(" ")}.`;
    expect(kelimeSayisi(gövde(206))).toBe(206);
    expect(metinSorunu(gövde(206), GTA)).toBeNull();
    const m = metinSorunu(gövde(207), GTA)!;
    expect(m).toContain("207 kelime");
    expect(m).toContain("kısalt");
  });
  it("kelimeAzamiOku: ayar.json seslendir.hedef_wps × 59 aşağı yuvarlanır; yok ya da bozuksa 206", () => {
    const d = mkdtempSync(join(tmpdir(), "kelime-"));
    try {
      expect(kelimeAzamiOku(d)).toBe(206);
      writeFileSync(join(d, "ayar.json"), JSON.stringify({ seslendir: { hedef_wps: 3.3 } }));
      expect(kelimeAzamiOku(d)).toBe(194);
      writeFileSync(join(d, "ayar.json"), "{bozuk");
      expect(kelimeAzamiOku(d)).toBe(206);
      expect(metinSorunu("There's a UFO in GTA 6, " + "w ".repeat(200), GTA, 190)).toContain("en çok 190 kelime");
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });
});
