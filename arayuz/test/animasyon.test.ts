import { createHash } from "node:crypto";
import { promises as dns } from "node:dns";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uygulamaKur, type Uygulama } from "../src/ana.js";
import type { Calistirici } from "../src/motor.js";
import { anahtarZinciri } from "../src/youtube/anahtar-zinciri.js";
import { yuklemeleriOku } from "../src/yukleme.js";
import { kesitKanaliYaz } from "./yardimci/kanal.js";
import { SahteAjan, type Senaryo } from "./yardimci/sahte-ajan.js";

const BID = "before-it-drops";
const TABAN = "/api/animasyon";
const FILM = { sinif: "film-dizi" };
const ISTEK = { ...FILM, etkinlik: "Örnek Prömiyer", kapsam: { "Hangi evren?": "Örnek evren" } };
const PLAN = { bolumler: [
  { sira: 1, karakter: "Çağla", onerilen_yayin_tarihi: "2027-01-02", dogrulanamayan: [] },
  { sira: 2, karakter: "Örnek", onerilen_yayin_tarihi: null, dogrulanamayan: ["Yayın tarihi"] },
] };
const SORULAR = { sorular: ["Hangi evren?"] };
const TARIH = "2026-12-02T00:00:00.000Z";
const BOLUM = "ornek-promiyer-1-cagla";
const YOUTUBE_KANAL = "UC1234567890123456789012";
const VIDEO_ID = "VIDEOabc123";
const BOLUM_UCU = `/api/bolum/${BOLUM}`;
const OLGULAR = { facts: [
  { id: "origin", claim: "The character first appears in the pilot.", sources: [{ url: "https://example.com/a" }, { url: "https://example.org/b" }] },
  { id: "cameo", claim: "A cameo is rumored.", sources: [{ url: "https://example.com/a" }, { url: "https://news.example.com/b" }] },
] };
const STIL = { oneriler: ["ink", "paper", "ink-alt"].map((id) => ({
  id, ad: id, lemo_stil: "ink-wash", gerekce: "Clear silhouettes", ornek_kare_t: 2,
  palet: { zemin: "#111111", murekkep: "#eeeeee", vurgu: "#ff5500" },
})) };
const METIN = { baslik: "The Pilot", lines: [
  { id: "hook", text: "Where did it all begin?", facts: [] },
  { id: "origin", text: "The character first appears in the pilot.", say: "The character debuts in the pilot.", facts: ["origin"] },
  { id: "end", text: "What comes next?", facts: [] },
] };
const OKUNUS = {
  hook: "Where'd it all begin?",
  origin: { say: "The character debuts in the pilot.", speed: 0.95, emotion: "neutral" },
};
const SAHNE = {
  sahne_js: "export const DEFAULT_PALETTE = {};\nexport function drawScene(g, { frame, profile, palette }) {}\n",
  kapak_js: "export function drawCover(g, { profile, palette, style }) {}\n",
  notlar: [],
};

let kok: string;
let depo: string;
let bolumler: string;
let python: string;
let u: Uygulama | undefined;
let cerez: string;
let uygulamaEnv: Record<string, string>;
let calistir: ReturnType<typeof vi.fn<Calistirici>>;

beforeEach(() => {
  vi.spyOn(dns, "lookup").mockRejectedValue(new Error("animasyon testlerinde DNS çağrısı yasak"));
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "bid-")));
  depo = path.join(kok, "depo");
  bolumler = path.join(depo, "kanallar", BID, "bolumler");
  fs.mkdirSync(bolumler, { recursive: true });
  fs.copyFileSync(new URL(`../../kanallar/${BID}/kanal.json`, import.meta.url), path.join(bolumler, "..", "kanal.json"));
  fs.writeFileSync(path.join(depo, "ayar.json"), JSON.stringify({ turler: {}, kara_liste: {}, varsayilan_kanal: "easter-egg-lab" }));
  kesitKanaliYaz(depo);
  python = path.join(depo, "animasyon", "lemo-opuscar", ".venv", "bin", "python");
  fs.mkdirSync(path.dirname(python), { recursive: true });
  fs.writeFileSync(python, "", { mode: 0o755 });
  calistir = vi.fn<Calistirici>(async (_komut, [, kanal, bolum, , sinif]) => {
    const hedef = path.join(bolumler, bolum!);
    fs.mkdirSync(hedef);
    fs.writeFileSync(path.join(hedef, "bolum.json"), JSON.stringify({ kanal, bolum, sinif, olusturuldu: TARIH }));
    return { kod: 0, out: hedef, err: "" };
  });
});

afterEach(async () => {
  try {
    await u?.kapat();
    expect(dns.lookup).not.toHaveBeenCalled();
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    u = undefined;
    fs.rmSync(kok, { recursive: true, force: true });
  }
});

function baslat(senaryo: Senaryo = {}, env: Record<string, string> = {}): SahteAjan {
  const ajan = new SahteAjan(senaryo);
  uygulamaEnv = { MOTOR_DEPO: depo, ARAYUZ_TEST: "1", MOTOR_MUZIK: path.join(kok, "muzik"), ANAHTAR_ZINCIRI: "bellek", ...env };
  u = uygulamaKur({
    env: uygulamaEnv,
    ajan, calistirici: calistir, kalpAtisiMs: 5,
  });
  cerez = u.oturum.degistir(u.oturum.tekKullanimlik)!;
  return ajan;
}

function istek(yol: string, govde?: object, kanal = BID, baslik?: HeadersInit): Promise<Response> {
  const headers = new Headers(baslik);
  headers.set("Host", `127.0.0.1:${u!.port}`);
  headers.set("Cookie", `arayuz_oturum=${cerez}`);
  headers.set("X-Kanal", kanal);
  headers.set("X-Arayuz", "1");
  headers.set("Content-Type", "application/json");
  return Promise.resolve(u!.app.request(yol, { headers, method: govde === undefined && !yol.endsWith("/surdur") ? "GET" : "POST", body: JSON.stringify(govde) }));
}

async function planIste(istekGovdesi = ISTEK): Promise<string> {
  expect((await istek(`${TABAN}/seri`, istekGovdesi)).status).toBe(202);
  await u!.sira.bosalt();
  const { durum, sorular, plan, seri } = await (await istek(`${TABAN}/seri`)).json();
  expect({ durum, sorular, plan }).toEqual({ durum: "hazir", sorular: [], plan: PLAN });
  return seri;
}

type OcrNedeni = { tur: string; t: number | null; metin: string; ayrinti: string };
type YapimSecenekleri = { ocrSha?: string; karisimdaSahneDegissin?: boolean; ikinciOcr?: 0 | 1; muziksiz?: boolean; ttsHatasi?: number; ocr?: 0 | 1 | 2; ocrNedeni?: OcrNedeni; env?: Record<string, string>; okunusJson?: string };
const BASARILI = { kod: 0, out: "", err: "" };
const YAPIM_ZAMANLARI = { mode: "voice", dur: 10, fade: { t0: 7, t1: 8 },
  lines: METIN.lines.map(({ text }, i) => ({ text, t0: i * 2, t1: i * 2 + 2 })) };

async function bolumAc(ek: Senaryo = {}, ses?: string, buildHatalari = 0, yapim?: YapimSecenekleri) {
  const ep = path.join(bolumler, BOLUM);
  const kanalYolu = path.join(bolumler, "..", "kanal.json");
  if (ses !== undefined) {
    const kanal = JSON.parse(fs.readFileSync(kanalYolu, "utf8"));
    kanal.ses.cartesia_ses = ses;
    if (yapim) {
      kanal.yayin.kategori = "24";
      kanal.yayin.sabit_hashtag = ["#BeforeItDrops"];
      kanal.yayin.youtube_kanal_kimligi = YOUTUBE_KANAL;
      kanal.kunye_satirlari = ["An Original Series"];
    }
    fs.writeFileSync(kanalYolu, JSON.stringify(kanal));
  }
  if (yapim) {
    const ayarYolu = path.join(depo, "ayar.json");
    const ayar = JSON.parse(fs.readFileSync(ayarYolu, "utf8"));
    ayar.youtube = { kota: { gunluk: 10000, yukleme_maliyeti: 1600 } };
    fs.writeFileSync(ayarYolu, JSON.stringify(ayar));
  }
  const lemo = path.join(depo, "animasyon/lemo-opuscar");
  fs.mkdirSync(path.join(lemo, "styles/ink-wash"), { recursive: true });
  fs.writeFileSync(path.join(lemo, "styles/ink-wash/STYLE.md"), "Fırça kılavuzu");
  for (const alt of ["sablon", "araclar", "profiller"]) {
    fs.cpSync(new URL(`../../animasyon/${alt}`, import.meta.url), path.join(depo, "animasyon", alt), { recursive: true });
  }
  if (yapim?.muziksiz) {
    const profilYolu = path.join(depo, "animasyon/profiller/shorts-reels.json");
    const profil = JSON.parse(fs.readFileSync(profilYolu, "utf8"));
    profil.ciktilar = [{ ad: "instagram", muzik: false }];
    fs.writeFileSync(profilYolu, JSON.stringify(profil));
  }
  fs.mkdirSync(path.join(depo, "montaj/font"), { recursive: true });
  for (const font of ["Montserrat.ttf", "Montserrat-OFL.txt"]) fs.writeFileSync(path.join(depo, "montaj/font", font), font);
  const arac = calistir.getMockImplementation()!;
  let ocrCagrisi = 0;
  calistir.mockImplementation(async (komut, argv, secenekler) => {
    const [betik, hedef, id] = argv;
    expect(secenekler.env).toMatchObject({ LEMO_KAFES: "1", LEMO_KAFES_SURE_SN: "900" });
    if (path.basename(betik!) === "build.sh") {
      expect(komut).toBe("/bin/sh");
      const onizleme = path.dirname(betik!);
      expect(fs.existsSync(path.join(ep, ".ajan-kodu"))).toBe(true);
      expect(fs.existsSync(path.join(onizleme, ".ajan-kodu"))).toBe(true);
      expect(fs.readFileSync(path.join(onizleme, "src/sahne.js"), "utf8")).toBe(fs.readFileSync(path.join(ep, "src/sahne.js"), "utf8"));
      if (yapim && (onizleme === ep || hedef === undefined)) {
        const onay = path.join(onizleme, "script/onay.json");
        expect(JSON.parse(fs.readFileSync(onay, "utf8"))).toMatchObject({ onaylayan: "kullanici" });
        fs.writeFileSync(path.join(onizleme, "script/lines.json"), JSON.stringify(YAPIM_ZAMANLARI));
        if (hedef === undefined) {
          expect(onizleme).not.toBe(ep);
          expect(secenekler.env?.DENEME).toBe("0");
          expect(fs.lstatSync(onay).isSymbolicLink()).toBe(true);
          fs.mkdirSync(path.join(onizleme, "publish"));
          fs.mkdirSync(path.join(onizleme, "review"));
          fs.writeFileSync(path.join(onizleme, "publish/final.mp4"), "sessiz");
          fs.writeFileSync(path.join(onizleme, "publish/cover.jpg"), "kapak");
          fs.writeFileSync(path.join(onizleme, "review/contact.jpg"), "contact");
          fs.writeFileSync(path.join(onizleme, "review/sahne.mp4"), "sahne");
          fs.writeFileSync(path.join(onizleme, "review/kapak-sahne.png"), "kapak sahnesi");
          fs.writeFileSync(path.join(onizleme, "review/bindirme-texts.json"), "{}");
          fs.mkdirSync(path.join(onizleme, "review/bindirme-ocr"));
          fs.writeFileSync(path.join(onizleme, "review/bindirme-ocr/kare-1.png"), "bindirme");
        }
        return BASARILI;
      }
      if (hedef === "check" && buildHatalari > 0) {
        buildHatalari--;
        return { kod: 1, out: "", err: "textcheck: sahne denetim hatası" };
      }
      if (hedef === "kare") {
        expect(argv.slice(2)).toEqual(["1", "5", "10"]);
        fs.mkdirSync(path.join(onizleme, "review/kare"), { recursive: true });
        for (const t of argv.slice(2)) fs.writeFileSync(path.join(onizleme, "review/kare", `t_${t}.jpg`), "kare");
      }
      return { kod: 0, out: "", err: "" };
    }
    if (betik?.endsWith("/karistir.sh")) {
      expect(komut).toBe("/bin/sh");
      if (yapim?.karisimdaSahneDegissin) fs.appendFileSync(path.join(hedef!, "review/sahne.mp4"), "değişti");
      for (const ad of yapim?.muziksiz ? ["instagram"] : ["youtube", "instagram"]) fs.writeFileSync(path.join(hedef!, "publish", ad + ".mp4"), ad);
      return BASARILI;
    }
    expect(komut).toBe(python);
    switch (path.basename(betik!)) {
      case "yeni_bolum.py": {
        const sonuc = await arac(komut, argv, secenekler);
        fs.cpSync(path.join(depo, "animasyon/sablon"), ep, { recursive: true });
        fs.writeFileSync(path.join(ep, "script/kanal.json"), JSON.stringify({ program_adi: "Test", kapanis_kunyesi: "BID", profil: {} }));
        if (yapim?.okunusJson !== undefined) fs.writeFileSync(path.join(ep, "script/say.json"), yapim.okunusJson);
        fs.writeFileSync(path.join(ep, "sahne.html"), "Bölümün kendi sayfası");
        fs.mkdirSync(path.join(ep, "fonts"), { recursive: true });
        return sonuc;
      }
      case "factlint.py":
        expect(fs.existsSync(path.join(hedef!, "research/facts.json"))).toBe(true);
        expect(fs.existsSync(path.join(hedef!, "script/narration.json"))).toBe(true);
        expect(fs.existsSync(path.join(hedef!, "script/lines.json"))).toBe(true);
        break;
      case "stil_oner.py": {
        expect(fs.readFileSync(path.join(hedef!, "sahne.html"), "utf8")).toContain("Episode scene");
        const oneriler = JSON.parse(fs.readFileSync(path.join(hedef!, "stil/oneriler.json"), "utf8")).oneriler;
        fs.mkdirSync(path.join(hedef!, "review/stil"), { recursive: true });
        for (const { id: isim } of oneriler) fs.writeFileSync(path.join(hedef!, "review/stil", `${isim}.jpg`), "jpeg");
        break;
      }
      case "stil_sec.py": {
        expect(argv.slice(3)).toEqual(["--secen", "kullanici"]);
        const { ad, lemo_stil, palet } = STIL.oneriler.find((o) => o.id === id)!;
        fs.writeFileSync(path.join(hedef!, "stil/secim.json"), JSON.stringify({ id, ad, lemo_stil, palet, secen: "kullanici", tarih: TARIH }));
        break;
      }
      case "muzik_sec.py":
        if (hedef === "liste") {
          return { ...BASARILI, out: [
            "used  Reprise — Artist  [50 sn]  CC0  | bölümler: before-it-drops/baska",
            "short  Short — Artist  [10 sn]  CC0  | bölümler: yok",
            "unlicensed  No — Artist  [50 sn]    | bölümler: yok",
            "fresh  Fresh — Artist  [50 sn]  CC0  | bölümler: baska-kanal/ornek",
            "next  Next — Artist  [50 sn]  CC0  | bölümler: yok",
          ].join("\n") };
        }
        if (id === "used" && !argv.includes("--tekrar-izin")) return { kod: 1, out: "", err: "tekrar yok" };
        fs.writeFileSync(path.join(hedef!, "audio/music.json"), JSON.stringify({ kimlik: id, tekrar_izin: argv.includes("--tekrar-izin") }));
        break;
      case "ocr_metin_denetle.py": {
        expect(hedef).toBe("--bolum");
        expect(id).toBeDefined();
        expect(argv.slice(1)).toEqual(["--bolum", id]);
        expect(JSON.parse(fs.readFileSync(path.join(id!, "script/kanal.json"), "utf8"))).toEqual({
          program_adi: "Test", kapanis_kunyesi: "BID", profil: {},
        });
        expect(fs.existsSync(path.join(id!, ".ajan-kodu"))).toBe(true);
        expect(fs.existsSync(path.join(id!, "publish/final.mp4"))).toBe(true);
        expect(JSON.parse(fs.readFileSync(path.join(id!, "script/lines.json"), "utf8"))).toEqual(YAPIM_ZAMANLARI);
        expect(fs.existsSync(path.join(ep, "paket.json"))).toBe(false);
        const kod = ++ocrCagrisi === 1 ? yapim?.ocr ?? 0 : yapim?.ikinciOcr ?? yapim?.ocr ?? 0;
        const neden = yapim?.ocrNedeni ?? { tur: "onaysiz", t: 12.4, metin: "REKLAM", ayrinti: "İzinli olmayan sözcük: REKLAM" };
        const kare = "review/ocr-ret/1.jpg";
        if (kod === 1) {
          fs.mkdirSync(path.join(id!, "review/ocr-ret"));
          fs.writeFileSync(path.join(id!, kare), `ret ${ocrCagrisi}`);
        }
        const hata = kod === 2 ? "Araç zaman aşımına uğradı" : undefined;
        const uyarilar = kod === 0 ? [{ tur: "bindirme_ocr", id: "prog", eksik: "Bir sözcük" }] : [];
        const sahne_sha256 = yapim?.ocrSha ?? createHash("sha256").update("sahne").digest("hex");
        return { kod, out: JSON.stringify({ kip: "katman", gecit: true, gecti: kod === 0,
          nedenler: kod === 1 ? [{ ...neden, kare }] : [], kare_sayisi: 11, sure_sn: 2.4,
          uyarilar, sahne_sha256, hata }), err: "" };
      }
      case "tts_cartesia.py":
        if (hedef === ep && yapim) {
          expect(argv).toEqual([betik, ep, "--voice", ses, "--lang", "en"]);
          const onay = JSON.parse(fs.readFileSync(path.join(ep, "script/onay.json"), "utf8"));
          expect(onay).toEqual({ metin_sha256: (await bolumOku()).metin.sha, onaylayan: "kullanici", tarih: expect.any(String) });
          if (yapim.ttsHatasi) {
            yapim.ttsHatasi--;
            return { kod: 1, out: "", err: "sahte sentez hatası" };
          }
          fs.mkdirSync(path.join(ep, "audio/voice"), { recursive: true });
          return BASARILI;
        }
        expect(argv).toEqual([betik, "tahmin", ep, "--voice", ses, "--lang", "en"]);
        return { kod: 0, out: "tahmin: 25 ücretli karakter (önbellekte 7) · Cartesia ≈ 1 kredi/karakter\n", err: "" };
      default:
        throw new Error(`beklenmeyen araç: ${betik}`);
    }
    return { kod: 0, out: "", err: "" };
  });
  const ajan = baslat({ bid_seri: { cikti: PLAN }, bid_arastirma: { cikti: OLGULAR }, bid_stil: { cikti: STIL },
    bid_sahne: { cikti: SAHNE }, bid_metin: { cikti: METIN }, ...ek }, yapim?.env);
  const seri = await planIste();
  expect((await istek(`${TABAN}/seri/${seri}/onayla`, { onay: seri, cikarilan: [2] })).status).toBe(200);
  await u!.sira.bosalt();
  return { ajan, ep, seri };
}

const bolumOku = async () => (await istek(BOLUM_UCU)).json();
const stilSec = () => istek(`${BOLUM_UCU}/stil`, { id: "ink" });

describe("§4.24 bölüm üretimi", () => {
  it("kapı 3 ücret onayı, güncel özet ve sahne denetimini zorunlu kılar", async () => {
    const { ep } = await bolumAc({}, "voice-id");
    const yol = `${BOLUM_UCU}/metin-onayla`;
    const onay = path.join(ep, "script/onay.json");
    const sha = "a".repeat(64);
    const hata = async (girdi: object, status: number, kod: string) => {
      const yanit = await istek(yol, girdi);
      expect(yanit.status).toBe(status);
      expect(await yanit.json()).toMatchObject({ kod });
    };
    await hata({ metin_sha256: sha }, 422, "ucretli_onay_gerekli");
    await hata({ metin_sha256: sha, ucretli_onay: true }, 409, "on_kosul");
    expect((await stilSec()).status).toBe(200);
    await u!.sira.bosalt();
    await hata({ metin_sha256: sha, ucretli_onay: true }, 409, "metin_degisti");
    expect(fs.existsSync(onay)).toBe(false);
    expect(calistir.mock.calls.filter(([, [betik, kip]]) => betik?.endsWith("tts_cartesia.py") && kip !== "tahmin")).toHaveLength(0);
    expect((await istek(`${BOLUM_UCU}/surdur`, {})).status).toBe(409);
  });

  it("animasyon araçlarına çağrı anındaki motor önceliğini iletir", async () => {
    await bolumAc();
    const aracOnceligi = (ad: string) => calistir.mock.calls.find(([, [betik]]) => betik?.endsWith(`/${ad}`))?.[2].oncelik;
    expect(aracOnceligi("stil_oner.py")).toBe("normal");
    expect((await istek("/api/oncelik", { kip: "sessiz" })).status).toBe(200);
    expect((await stilSec()).status).toBe(200);
    await u!.sira.bosalt();
    expect(aracOnceligi("stil_sec.py")).toBe("sessiz");
  });

  it("bölümleri kanala göre ve en yeni önce listeler", async () => {
    const { seri } = await bolumAc();
    const eski = path.join(bolumler, "eski");
    fs.mkdirSync(eski);
    fs.writeFileSync(path.join(eski, "bolum.json"), JSON.stringify({ bolum: "eski", kanal: BID, sinif: FILM.sinif, olusturuldu: TARIH }));
    const r = await istek("/api/bolumler");
    expect(r.status).toBe(200);
    expect((await r.json()).bolumler).toEqual([
      { bolum: BOLUM, seri, sinif: FILM.sinif, karakter: "Çağla", asama: "stil", durum: "bekliyor", guncelleme: expect.any(String) },
      { bolum: "eski", seri: null, sinif: FILM.sinif, karakter: null, asama: "arastirma", durum: "bekliyor", guncelleme: TARIH },
    ]);
    expect((await istek("/api/bolumler", undefined, "easter-egg-lab")).status).toBe(409);
  });

  it("zayıf olguyu unknown yazar ve metni yalnız stil ucundan sonra başlatır", async () => {
    const { ajan, ep } = await bolumAc();
    const ajaniCalistir = vi.spyOn(ajan, "calistir");
    const facts = JSON.parse(fs.readFileSync(path.join(ep, "research/facts.json"), "utf8"));
    expect(facts).toEqual([OLGULAR.facts[0], { ...OLGULAR.facts[1], status: "unknown" }]);
    expect(ajan.cagrilar.map(({ asama }) => asama)).toEqual(["bid_seri", "bid_arastirma", "bid_stil"]);
    expect(await (await istek(`${BOLUM_UCU}/metin-duzelt`, { not: "Düzelt" })).json()).toMatchObject({ hata: expect.any(String) });
    expect(fs.existsSync(path.join(ep, "stil/secim.json"))).toBe(false);
    expect((await istek(`${BOLUM_UCU}/stil`, { id: "no-such-style" })).status).toBe(400);
    const { id, ad, lemo_stil, palet } = STIL.oneriler[0]!;
    fs.writeFileSync(path.join(ep, "stil/secim.json"), JSON.stringify({ id, ad, lemo_stil, palet, secen: "kullanici", tarih: TARIH }));
    expect((await bolumOku()).stil.secim).toBeNull();
    expect((await istek(`${BOLUM_UCU}/metin-duzelt`, { not: "Kapıyı geçme" })).status).toBe(409);
    expect((await stilSec()).status).toBe(200);
    await u!.sira.bosalt();
    expect(ajan.cagrilar.map(({ asama }) => asama)).toEqual(["bid_seri", "bid_arastirma", "bid_stil", "bid_sahne", "bid_metin"]);
    expect(ajan.cagrilar.find(({ asama }) => asama === "bid_sahne")).toMatchObject({
      girdi: { stil_kilavuzu: { "STYLE.md": "Fırça kılavuzu" }, dosyalar: {
        "src/sahne-ana.js": expect.any(String), "script/narration.json": expect.any(String),
      } },
    });
    expect(ajaniCalistir.mock.calls.find(([istek]) => istek.asama === "bid_sahne")?.[0].okunur).toEqual([
      ...["research/facts.json", "stil/secim.json", "stil/oneriler.json", "script/narration.json", "script/kanal.json",
        "src/sahne.js", "src/kapak.js", "src/sahne-ana.js"].map((alt) => path.join(ep, alt)),
      path.join(depo, "animasyon/lemo-opuscar/styles/ink-wash"),
    ]);
    const komutlar = calistir.mock.calls.map(([, args]) => args);
    expect(komutlar.filter(([betik]) => betik?.endsWith("/build.sh")).map((args) => args.slice(1))).toEqual([
      ["check"], ["kare", "1", "5", "10"], ["proxy"],
    ]);
    expect(komutlar.flat().some((arg) => arg === "--test" || arg.endsWith(".test.mjs"))).toBe(false);
    expect(await bolumOku()).toMatchObject({
      stil: { oneriler: STIL.oneriler, secim: { id: "ink", secen: "kullanici" } },
      metin: { narration: METIN, sha: expect.stringMatching(/^[a-f0-9]{64}$/), ucret: null },
      durum: expect.stringMatching(/Cartesia.*ses/i),
    });
    expect(calistir.mock.calls.some(([, [betik]]) => betik?.endsWith("/tts_cartesia.py"))).toBe(false);
    expect(await (await istek(`${BOLUM_UCU}/medya/stil-ink`)).text()).toBe("jpeg");
    expect((await bolumOku()).medya).toMatchObject(Object.fromEntries([1, 5, 10].map((t) => [`kare-${t}`, `${BOLUM_UCU}/medya/kare-${t}`])));
    expect(await (await istek(`${BOLUM_UCU}/medya/kare-5`)).text()).toBe("kare");
    for (const anahtar of ["stil-..%2F..%2Findex", "kare-..%2Fstil%2Fink", "final"]) {
      expect((await istek(`${BOLUM_UCU}/medya/${anahtar}`)).status).toBe(404);
    }
    fs.symlinkSync(path.join(ep, "sahne.html"), path.join(ep, "review/contact.jpg"));
    expect((await istek(`${BOLUM_UCU}/medya/contact`)).status).toBe(422);
    fs.rmSync(path.join(ep, "review/kare"), { recursive: true });
    fs.symlinkSync(path.join(ep, "review/stil"), path.join(ep, "review/kare"));
    expect((await istek(`${BOLUM_UCU}/medya/kare-2`)).status).toBe(422);
  });

  it("geçersiz kodu yazmadan son_red ile bir kez düzeltir", async () => {
    const { ajan, ep } = await bolumAc({ bid_sahne: [
      { cikti: { ...SAHNE, sahne_js: SAHNE.sahne_js + "// fetch(" } }, { cikti: SAHNE },
    ] });
    fs.unlinkSync(path.join(ep, "script/narration.json"));
    expect((await stilSec()).status).toBe(200);
    await u!.sira.bosalt();
    const sahne = ajan.cagrilar.filter(({ asama }) => asama === "bid_sahne");
    expect(sahne).toHaveLength(2);
    expect(sahne[0]!.girdi).toMatchObject({ dosyalar: expect.not.objectContaining({ "script/narration.json": expect.anything() }) });
    expect(sahne[1]!.girdi).toMatchObject({ son_red: expect.stringContaining("fetch(") });
    expect(await bolumOku()).toMatchObject({ adimlar: expect.arrayContaining([{ asama: "sahne", durum: "bitti" }]) });
  });

  it("ikinci kod reddinde işaret, kod, yapım ve metin adımlarına geçmez", async () => {
    const { ajan, ep } = await bolumAc({ bid_sahne: { cikti: { ...SAHNE, kapak_js: "/* eval */" } } });
    const sahne = fs.readFileSync(path.join(ep, "src/sahne.js"), "utf8");
    expect((await stilSec()).status).toBe(200);
    await u!.sira.bosalt();
    expect(ajan.cagrilar.map(({ asama }) => asama).slice(-2)).toEqual(["bid_sahne", "bid_sahne"]);
    expect(fs.existsSync(path.join(ep, ".ajan-kodu"))).toBe(false);
    expect(fs.readFileSync(path.join(ep, "src/sahne.js"), "utf8")).toBe(sahne);
    expect(calistir.mock.calls.some(([, [betik]]) => betik?.endsWith("/build.sh"))).toBe(false);
    expect(await bolumOku()).toMatchObject({ asama: "sahne", durum: "hata", metin: { narration: null, ucret: null } });
  });

  it.each([1, 2])("başarısız build check sayısı %i ise en çok bir düzeltme ister", async (hataSayisi) => {
    const { ajan, ep } = await bolumAc({}, "voice-id", hataSayisi);
    expect((await stilSec()).status).toBe(200);
    await u!.sira.bosalt();
    const sahne = ajan.cagrilar.filter(({ asama }) => asama === "bid_sahne");
    expect(sahne).toHaveLength(2);
    expect(sahne[1]!.girdi).toMatchObject({ son_red: expect.stringContaining("textcheck: sahne denetim hatası") });
    expect(fs.existsSync(path.join(ep, ".ajan-kodu"))).toBe(true);
    const [, , sonBuild] = calistir.mock.calls.filter(([, [betik]]) => betik?.endsWith("/build.sh"));
    if (hataSayisi === 1) {
      expect(sonBuild?.[1].slice(1)).toEqual(["kare", "1", "5", "10"]);
      expect(await bolumOku()).toMatchObject({ durum: "hazir" });
    } else {
      expect(sonBuild).toBeUndefined();
      expect(ajan.cagrilar.some(({ asama }) => asama === "bid_metin")).toBe(false);
      expect((await istek(`${BOLUM_UCU}/metin-duzelt`, { not: "Kapıyı geçme" })).status).toBe(409);
      expect(await bolumOku()).toMatchObject({ asama: "sahne", durum: "hata", metin: { sha: null, ucret: null } });
    }
  });

  it("araştırma factlint ihlalini durum ve SSE olayında gösterir", async () => {
    const arac = calistir.getMockImplementation()!;
    // Sıra: bölüm açma, factlint. Sadece ikinci araç çağrısını düşür.
    calistir.mockImplementationOnce(arac).mockResolvedValueOnce({ kod: 1, out: "ONESRC origin", err: "" });
    const { ajan } = await bolumAc();
    expect(ajan.cagrilar.map(({ asama }) => asama)).toEqual(["bid_seri", "bid_arastirma"]);
    expect(await bolumOku()).toMatchObject({ asama: "arastirma", durum: "hata" });
    const r = await istek(`${BOLUM_UCU}/olaylar`);
    const okuyucu = r.body!.getReader();
    let olaylar = "";
    try {
      for (let i = 0; i < 8 && !olaylar.includes("ONESRC origin"); i++) {
        olaylar += new TextDecoder().decode((await okuyucu.read()).value);
      }
      expect(olaylar).toMatch(/factlint\.py.*çıkış 1.*ONESRC origin/);
    } finally {
      await okuyucu.cancel();
    }
  });

  it("olmayan lemo stilini render ve seçim öncesinde reddeder", async () => {
    await bolumAc({ bid_stil: { cikti: { oneriler: STIL.oneriler.map((o) => ({ ...o, lemo_stil: "yok" })) } } });
    expect(await bolumOku()).toMatchObject({ asama: "stil", durum: "hata", stil: { oneriler: [], secim: null } });
    expect(calistir.mock.calls.some(([, [betik]]) => betik?.endsWith("/stil_oner.py"))).toBe(false);
    expect((await stilSec()).status).toBe(409);
  });

  it("olgusuz gövdeyi ve unknown olguya bağlı metni reddeder", async () => {
    await bolumAc({ bid_metin: [
      { cikti: { ...METIN, lines: [METIN.lines[0], { ...METIN.lines[1], facts: [] }, METIN.lines[2]] } },
      { cikti: { ...METIN, lines: [METIN.lines[0], { ...METIN.lines[1], facts: ["cameo"] }, METIN.lines[2]] } },
    ] });
    expect((await stilSec()).status).toBe(200);
    await u!.sira.bosalt();
    expect(await bolumOku()).toMatchObject({ asama: "metin", durum: "hata", metin: { narration: null } });
    expect((await istek(`${BOLUM_UCU}/metin-duzelt`, { not: "Başka bir olgu" })).status).toBe(202);
    await u!.sira.bosalt();
    expect(await bolumOku()).toMatchObject({ asama: "metin", durum: "hata", metin: { narration: null } });
  });

  it("bölüm yanıtında okunus ve SHA aynı telaffuz dosyasını izler", async () => {
    const { ep } = await bolumAc({}, "voice-id");
    expect((await bolumOku()).metin).toMatchObject({ narration: null, okunus: null, sha: null, sha_girdileri: [] });
    expect((await stilSec()).status).toBe(200);
    await u!.sira.bosalt();

    const ham = fs.readFileSync(path.join(ep, "script/narration.json"));
    const ozet = (say = "") => createHash("sha256").update(Buffer.concat([ham, Buffer.from([0]), Buffer.from(say)])).digest("hex");
    const yalnizAnlatim = { narration: METIN, okunus: null, sha: ozet(), sha_girdileri: ["script/narration.json"] };
    expect((await bolumOku()).metin).toMatchObject(yalnizAnlatim);

    const sayYolu = path.join(ep, "script/say.json");
    const ilkOkunus = { ...OKUNUS, hook: " Where did it all begin? " };
    const ilkSay = JSON.stringify(ilkOkunus, null, 2) + "\n";
    fs.writeFileSync(sayYolu, ilkSay);
    const girdiler = ["script/narration.json", "script/say.json"];
    const { metin: ilk } = await bolumOku();
    expect(ilk).toMatchObject({ narration: METIN, okunus: ilkOkunus, sha: ozet(ilkSay), sha_girdileri: girdiler, ucret: null });

    const okunus = { ...OKUNUS, hook: "Where did it start?" };
    const sonSay = JSON.stringify(okunus);
    fs.writeFileSync(sayYolu, sonSay);
    expect((await bolumOku()).metin).toMatchObject({ narration: METIN, okunus, sha: ozet(sonSay), sha_girdileri: girdiler });
    expect(ozet(sonSay)).not.toBe(ilk.sha);
    const onay = await istek(`${BOLUM_UCU}/metin-onayla`, { metin_sha256: ilk.sha, ucretli_onay: true });
    expect(onay.status).toBe(409);
    expect(await onay.json()).toMatchObject({ kod: "metin_degisti" });
    fs.rmSync(sayYolu);
    expect((await bolumOku()).metin).toMatchObject(yalnizAnlatim);
  });

  it("geçersiz telaffuz ücret tahmininden önce metin adımını düşürür", async () => {
    await bolumAc({}, "voice-id", 0, { okunusJson: '{"origin":{"speed":"hızlı"}}' });
    expect((await stilSec()).status).toBe(200);
    await u!.sira.bosalt();
    expect(await bolumOku()).toMatchObject({
      asama: "metin", durum: "hata",
      adimlar: expect.arrayContaining([{ asama: "metin", durum: "hata" }]),
      metin: { narration: METIN, okunus: null, sha: null, sha_girdileri: [], ucret: null },
    });
    expect(calistir.mock.calls.some(([, [betik]]) => betik?.endsWith("/tts_cartesia.py"))).toBe(false);
  });

  it.each([
    ["bozuk JSON", '{"origin":'],
    ["bozuk UTF-8", Buffer.concat([Buffer.from('{"origin":"'), Buffer.from([0xff]), Buffer.from('"}')])],
    ["dizi", '["Pilot."]'],
    ["null", 'null'],
    ["sayısal telaffuz", '{"origin":42}'],
    ["bilinmeyen alan", '{"origin":{"voice":"another-voice"}}'],
    ["geçersiz satır kimliği", '{"__proto__":"Pilot."}'],
  ])("sonradan gelen geçersiz telaffuzu (%s) onaya kapatır", async (_ad, say) => {
    const { ep } = await bolumAc({}, "voice-id");
    expect((await stilSec()).status).toBe(200);
    await u!.sira.bosalt();
    fs.writeFileSync(path.join(ep, "script/say.json"), say);
    expect(await bolumOku()).toMatchObject({
      asama: "metin", durum: "hata",
      adimlar: expect.arrayContaining([{ asama: "metin", durum: "hata" }]),
      metin: { narration: METIN, okunus: null, sha: null, sha_girdileri: [], ucret: null },
    });
    const ham = fs.readFileSync(path.join(ep, "script/narration.json"));
    const sha = createHash("sha256").update(ham).update("\0").update(say).digest("hex");
    const onay = await istek(`${BOLUM_UCU}/metin-onayla`, { metin_sha256: sha, ucretli_onay: true });
    expect(onay.status).toBe(409);
    expect(await onay.json()).toMatchObject({ kod: "metin_degisti" });
    expect(fs.existsSync(path.join(ep, "script/onay.json"))).toBe(false);
    expect(ucretliCagrilar()).toHaveLength(0);
  });

  it("düzeltme önce onayı düşürür ve ücret ayardan hesaplanır", async () => {
    const { ep } = await bolumAc({ bid_metin: [{ cikti: METIN }, { cikti: { ...METIN, baslik: "A new title" } }] }, "voice-id");
    expect((await stilSec()).status).toBe(200);
    await u!.sira.bosalt();
    const { metin: ilk } = await bolumOku();
    expect(ilk.ucret).toEqual({ ucretli_karakter: 25, onbellek_karakter: 7, tahmini_tutar: null });
    const ayar = path.join(depo, "ayar.json");
    const config = JSON.parse(fs.readFileSync(ayar, "utf8"));
    fs.writeFileSync(ayar, JSON.stringify({ ...config, seslendir: { cartesia_karakter_ucreti: { deger_1000_karakter: 2, para_birimi: "USD" } } }));
    expect((await bolumOku()).metin.ucret.tahmini_tutar).toEqual({ deger: 0.05, para_birimi: "USD" });
    const onay = path.join(ep, "script/onay.json");
    fs.writeFileSync(onay, "{}");
    expect((await istek(`${BOLUM_UCU}/metin-duzelt`, { not: "" })).status).toBe(400);
    let birak!: () => void;
    const engel = new Promise<void>((coz) => { birak = coz; });
    const bekleyen = u!.sira.ekle("test:bekle", () => engel);
    try {
      expect((await istek(`${BOLUM_UCU}/metin-duzelt`, { not: "Başlığı düzelt" })).status).toBe(202);
      expect((await bolumOku()).durum).toBe("sirada");
      expect(fs.existsSync(onay)).toBe(false);
    } finally {
      birak();
      await bekleyen;
    }
    await u!.sira.bosalt();
    expect((await bolumOku()).metin.narration.baslik).toBe("A new title");
    await u!.kapat();
    baslat();
    expect((await bolumOku()).metin.narration.baslik).toBe("A new title");
  });

  it("onay silinemediğinde 500 döner ve düzeltmeyi sıraya almaz", async () => {
    const { ajan, ep } = await bolumAc({}, "voice-id");
    expect((await stilSec()).status).toBe(200);
    await u!.sira.bosalt();
    fs.mkdirSync(path.join(ep, "script/onay.json"));
    const ekle = vi.spyOn(u!.sira, "ekle");
    expect((await istek(`${BOLUM_UCU}/metin-duzelt`, { not: "Düzelt" })).status).toBe(500);
    expect(ekle).not.toHaveBeenCalled();
    expect(ajan.cagrilar.filter(({ asama }) => asama === "bid_metin")).toHaveLength(1);
    expect(await bolumOku()).toMatchObject({ asama: "ucret", durum: "hazir" });
  });

  it("metin kapısı ihlalinden sonra stil yeniden seçilir ve ücret tahmini alınır", async () => {
    await bolumAc({ bid_metin: [
      { cikti: METIN, dosyalar: { [`kanallar/${BID}/bolumler/${BOLUM}/stil/secim.json`]: "{}" } },
      { cikti: METIN },
    ] }, "voice-id");
    expect((await stilSec()).status).toBe(200);
    await u!.sira.bosalt();
    expect(await bolumOku()).toMatchObject({
      asama: "stil", durum: "bekliyor", stil: { oneriler: STIL.oneriler, secim: null },
      adimlar: expect.arrayContaining([{ asama: "metin", durum: "hata" }]),
      metin: { narration: null, sha: null, ucret: null },
    });
    const r = await istek(`${BOLUM_UCU}/olaylar`);
    const okuyucu = r.body!.getReader();
    let olaylar = "";
    try {
      for (let i = 0; i < 18 && !olaylar.includes("ajan izinli alanın dışına dokundu"); i++) {
        olaylar += new TextDecoder().decode((await okuyucu.read()).value);
      }
      expect(olaylar).toMatch(/"tur":"hata","ileti":"ajan izinli alanın dışına dokundu"/);
    } finally {
      await okuyucu.cancel();
    }
    expect((await istek(`${BOLUM_UCU}/stil`, { id: "paper" })).status).toBe(200);
    await u!.sira.bosalt();
    expect(await bolumOku()).toMatchObject({
      asama: "ucret", durum: "hazir", stil: { secim: { id: "paper" } },
      metin: { narration: METIN, ucret: { ucretli_karakter: 25 } },
    });
  });

  it("ajan bölüm dosyasına yazarsa sonucu yayınlamaz", async () => {
    const { ep } = await bolumAc({ bid_arastirma: { cikti: OLGULAR, dosyalar: {
      [`kanallar/${BID}/bolumler/${BOLUM}/stil/secim.json`]: "{}",
    } } });
    expect(await bolumOku()).toMatchObject({ asama: "arastirma", durum: "hata", stil: { secim: null } });
    expect(fs.existsSync(path.join(ep, "research/facts.json"))).toBe(false);
    expect((await stilSec()).status).toBe(409);
  });
});

async function kapidaBekle(secenek: YapimSecenekleri = {}, senaryo: Senaryo = {}) {
  const baglam = await bolumAc(senaryo, "voice-id", 0, secenek);
  expect((await stilSec()).status).toBe(200);
  await u!.sira.bosalt();
  const { metin } = await bolumOku();
  expect(metin.ucret).toMatchObject({ ucretli_karakter: 25 });
  return { ...baglam, onayla: () => istek(`${BOLUM_UCU}/metin-onayla`, { metin_sha256: metin.sha, ucretli_onay: true }) };
}

const ucretliCagrilar = () => calistir.mock.calls.filter(([, [betik, kip]]) =>
  betik?.endsWith("/tts_cartesia.py") && kip !== "tahmin");

describe("§4.24 bölüm teslimi", () => {
  it("katman OCR dış araç için standart yapım süresini kullanır", async () => {
    const { onayla } = await kapidaBekle({});
    const timeout = vi.spyOn(AbortSignal, "timeout");
    try {
      expect((await onayla()).status).toBe(202);
      await u!.sira.bosalt();
      expect(new Set(timeout.mock.calls.map(([ms]) => ms))).toEqual(new Set([3_600_000]));
    } finally {
      timeout.mockRestore();
    }
  });

  it("ses, zamanlama, müzik, tam build, OCR, karışım ve paketi sırayla çalıştırır", async () => {
    const { ep, onayla } = await kapidaBekle();
    const onayYolu = path.join(ep, "script/onay.json");
    expect(fs.existsSync(onayYolu)).toBe(false);
    const ilkCagri = calistir.mock.calls.length;
    expect((await onayla()).status).toBe(202);
    const onay = fs.readFileSync(onayYolu, "utf8");
    await u!.sira.bosalt();
    expect(calistir.mock.calls.slice(ilkCagri).map(([, [betik]]) => path.basename(betik!))).toEqual([
      "tts_cartesia.py", "build.sh", "muzik_sec.py", "muzik_sec.py", "build.sh", "ocr_metin_denetle.py", "karistir.sh",
    ]);
    expect(calistir.mock.calls.filter(([, [betik]]) => betik?.endsWith("/muzik_sec.py")).map(([, argv]) => argv.slice(1))).toEqual([
      ["liste"], [ep, "fresh"],
    ]);
    expect(calistir.mock.calls.every(([, argv, secenek]) => !argv.includes("--test") && secenek.env?.LEMO_KAFES === "1")).toBe(true);
    expect(fs.readFileSync(onayYolu, "utf8")).toBe(onay);
    const paket = JSON.parse(fs.readFileSync(path.join(ep, "paket.json"), "utf8"));
    expect(paket).toEqual({
      platformlar: { youtube: "publish/youtube.mp4", instagram: "publish/instagram.mp4" }, kapak: "publish/cover.jpg",
      baslik: "The Pilot", aciklama: expect.stringContaining("https://example.org/b"), hashtag: ["#BeforeItDrops", "#Çağla"],
    });
    expect(paket.aciklama).not.toContain("news.example.com");
    expect(fs.readFileSync(path.join(ep, "review/kapak-sahne.png"), "utf8")).toBe("kapak sahnesi");
    expect(fs.readFileSync(path.join(ep, "review/bindirme-ocr/kare-1.png"), "utf8")).toBe("bindirme");
    expect(await bolumOku()).toMatchObject({
      asama: "paket", durum: "bitti",
      medya: Object.fromEntries(["youtube", "instagram", "kapak", "final", "contact"].map((anahtar) => [anahtar, `${BOLUM_UCU}/medya/${anahtar}`])),
    });
    expect((await istek(`${BOLUM_UCU}/medya/../paket.json`)).status).toBe(404);
    const video = await istek(`${BOLUM_UCU}/medya/youtube`, undefined, BID, { Range: "bytes=0-2" });
    expect(video.status).toBe(206);
    expect(await video.text()).toBe("you");
    fs.rmSync(path.join(ep, "publish/instagram.mp4"));
    fs.linkSync(path.join(ep, "publish/youtube.mp4"), path.join(ep, "publish/instagram.mp4"));
    expect((await istek(`${BOLUM_UCU}/medya/instagram`)).status).toBe(422);
    fs.rmSync(path.join(ep, "publish/instagram.mp4"));
    fs.renameSync(path.join(ep, "publish"), path.join(ep, "tasinan"));
    fs.symlinkSync(path.join(ep, "tasinan"), path.join(ep, "publish"));
    expect((await istek(`${BOLUM_UCU}/medya/youtube`)).status).toBe(422);
  });

  it("müziksiz profil kitaplığı çağırmaz ve yalnız profil teslimini sunar", async () => {
    const { ep, onayla } = await kapidaBekle({ muziksiz: true });
    expect((await onayla()).status).toBe(202);
    await u!.sira.bosalt();
    expect(calistir.mock.calls.some(([, [betik]]) => betik?.endsWith("/muzik_sec.py"))).toBe(false);
    expect(JSON.parse(fs.readFileSync(path.join(ep, "paket.json"), "utf8")).platformlar).toEqual({
      instagram: "publish/instagram.mp4",
    });
    expect((await istek(`${BOLUM_UCU}/medya/youtube`)).status).toBe(404);
    expect((await istek(`${BOLUM_UCU}/yukle`, { onay: BOLUM })).status).toBe(409);
  });

  it("denetimden sonra sahne kodu değişirse ücretli aracı başlatmaz", async () => {
    const { ep, onayla } = await kapidaBekle();
    fs.appendFileSync(path.join(ep, "src/sahne.js"), "\n// düzenleme");
    const yanit = await onayla();
    expect(yanit.status).toBe(409);
    expect(await yanit.json()).toMatchObject({ kod: "on_kosul" });
    expect(fs.existsSync(path.join(ep, "script/onay.json"))).toBe(false);
    expect(ucretliCagrilar()).toHaveLength(0);
  });

  it("TTS hatasını ancak kullanıcı sürdürünce yeniden dener", async () => {
    const { ep, onayla } = await kapidaBekle({ ttsHatasi: 1 });
    expect((await onayla()).status).toBe(202);
    const onayYolu = path.join(ep, "script/onay.json");
    const onceki = fs.statSync(onayYolu);
    const onayIcerigi = fs.readFileSync(onayYolu);
    await u!.sira.bosalt();
    expect(await bolumOku()).toMatchObject({ asama: "ses", durum: "hata" });
    expect(ucretliCagrilar()).toHaveLength(1);
    expect((await onayla()).status).toBe(409);
    expect(ucretliCagrilar()).toHaveLength(1);
    calistir.mockClear();
    for (const g of [undefined, {}, { ucretli_onay: true }, { ucretli_onay: false }]) {
      const yanit = await istek(`${BOLUM_UCU}/surdur`, g);
      expect(yanit.status).toBe(422);
      expect(await yanit.json()).toMatchObject({ kod: "ucretli_onay_gerekli" });
    }
    expect((await istek(`${BOLUM_UCU}/surdur`, { baska: true })).status).toBe(400);
    const eski = await istek(`${BOLUM_UCU}/surdur`, { ucretli_onay: true, metin_sha256: "0".repeat(64) });
    expect(eski.status).toBe(409);
    expect(await eski.json()).toMatchObject({ kod: "metin_degisti" });
    expect(ucretliCagrilar()).toHaveLength(0);
    const onay = { ucretli_onay: true, metin_sha256: (await bolumOku()).metin.sha };
    expect((await istek(`${BOLUM_UCU}/surdur`, onay)).status).toBe(200);
    await u!.sira.bosalt();
    expect(ucretliCagrilar()).toHaveLength(1);
    expect(await bolumOku()).toMatchObject({ asama: "paket", durum: "bitti" });
    expect(fs.statSync(onayYolu).mtimeMs).toBe(onceki.mtimeMs);
    expect(fs.statSync(onayYolu).ino).toBe(onceki.ino);
    expect(fs.readFileSync(onayYolu)).toEqual(onayIcerigi);
  });

  it("tekrar iznini yalnız müzik ucundan alır ve bitmiş bölümü yeniden karıştırır", async () => {
    const { ep, onayla } = await kapidaBekle();
    expect((await onayla()).status).toBe(202);
    await u!.sira.bosalt();
    const onceki = calistir.mock.calls.length;
    expect((await istek(`${BOLUM_UCU}/muzik`, { kimlik: "used" })).status).toBe(409);
    const arac = calistir.getMockImplementation()!;
    let karisiyor!: () => void;
    let bitir!: () => void;
    const basladi = new Promise<void>((coz) => { karisiyor = coz; });
    const bekle = new Promise<void>((coz) => { bitir = coz; });
    calistir.mockImplementation(async (...args) => {
      if (args[1][0]?.endsWith("/karistir.sh")) {
        karisiyor();
        await bekle;
      }
      return arac(...args);
    });
    const degisim = istek(`${BOLUM_UCU}/muzik`, { kimlik: "used", tekrar_izin: true });
    try {
      await Promise.race([basladi, degisim]);
      expect(await bolumOku()).toMatchObject({ asama: "karistir", durum: "calisiyor" });
    } finally {
      bitir();
    }
    expect((await degisim).status).toBe(200);
    expect(calistir.mock.calls.slice(onceki).map(([, argv]) => [path.basename(argv[0]!), ...argv.slice(1)])).toEqual([
      ["muzik_sec.py", ep, "used"], ["muzik_sec.py", ep, "used", "--tekrar-izin"], ["karistir.sh", ep],
    ]);
    expect(await bolumOku()).toMatchObject({ asama: "paket", durum: "bitti" });
  });

  it.each([1, 2] as const)("OCR çıkış %i reddinde karışımı ve paketi durdurur", async (ocr) => {
    const { ajan, ep, onayla } = await kapidaBekle({ ocr });
    expect((await onayla()).status).toBe(202);
    await u!.sira.bosalt();
    const kayitYolu = path.join(ep, ".arayuz-uretim.json");
    const govde = await bolumOku();
    const kayit = JSON.parse(fs.readFileSync(kayitYolu, "utf8"));
    expect(govde).toMatchObject({ asama: "ocr", durum: "hata" });
    expect(govde.ocr).toEqual({
      durum: ocr === 1 ? "ret" : "yapilamadi", kip: "katman", uyarilar: [], zaman: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/), kare_sayisi: 11,
      bulgular: ocr === 1 ? [{ t: 12.4, metin: "REKLAM", tur: "onaysiz", ileti: "Onaysız yazı: “REKLAM” (12,4 sn)",
        kare: `${BOLUM_UCU}/medya/ocr-ret-1` }] : [],
    });
    expect(kayit.ocr.durum).toBe(govde.ocr.durum);
    expect(kayit.olaylar.findLast(({ tur }: { tur: string }) => tur === "hata")).toMatchObject({
      ileti: expect.stringContaining(ocr === 1 ? "Onaysız yazı: “REKLAM” (12,4 sn)" : "Araç zaman aşımına uğradı"),
    });
    expect(fs.existsSync(path.join(ep, "paket.json"))).toBe(false);
    expect(fs.existsSync(path.join(ep, "publish/final.mp4"))).toBe(false);
    expect((await istek(`${BOLUM_UCU}/medya/final`)).status).toBe(404);
    expect((await istek(`${BOLUM_UCU}/yukle`, { onay: BOLUM })).status).toBe(409);
    expect(calistir.mock.calls.some(([, [betik]]) => betik?.endsWith("/karistir.sh"))).toBe(false);
    const sahneCagrilari = () => ajan.cagrilar.filter(({ asama }) => asama === "bid_sahne");
    expect(sahneCagrilari()).toHaveLength(ocr === 1 ? 2 : 1);
    if (ocr === 1) {
      const { son_red } = sahneCagrilari().at(-1)!.girdi as { son_red: string };
      expect(son_red).toContain("Onaysız yazı: “REKLAM” (12,4 sn)");
      expect(son_red).toContain("Yazıya benzeyen süs kullanma");
      expect(await (await istek(govde.ocr.bulgular[0].kare)).text()).toBe("ret 2");
      expect((await istek(`${BOLUM_UCU}/medya/ocr-ret-..%2F1`)).status).toBe(404);
      fs.renameSync(path.join(ep, "review/ocr-ret/1.jpg"), path.join(ep, "review/ocr-ret/asil.jpg"));
      fs.symlinkSync("asil.jpg", path.join(ep, "review/ocr-ret/1.jpg"));
      expect((await istek(govde.ocr.bulgular[0].kare)).status).toBe(422);
      expect((await istek(`${BOLUM_UCU}/surdur`)).status).toBe(409);
      expect(sahneCagrilari()).toHaveLength(2);
      expect(ucretliCagrilar()).toHaveLength(1);
    }
    const sonuc = (await bolumOku()).ocr;
    await u!.kapat();
    baslat();
    expect((await bolumOku()).ocr).toEqual(sonuc);
  });

  it.each([
    [{ tur: "onaysiz", t: 4.5, metin: "First Second", ayrinti: "Farklı cümlelerden birleşik yazı" },
      "onaysiz", "Farklı cümlelerden birleşik yazı: “First Second” (4,5 sn)"],
    [{ tur: "eksik_cumle", t: 6.3, metin: "What comes next?", ayrinti: "3. cümle ekranda okunmadı" },
      "eksik", "3. cümle ekranda okunmadı: “What comes next?”"],
    [{ tur: "alan_disi", t: 1.1, metin: "The Pilot", ayrinti: "OCR kutusu profilin güvenli alanlarının dışında" },
      "guvenli_alan", "Güvenli alan dışında yazı: “The Pilot” (1,1 sn)"],
    [{ tur: "kunye_yok", t: null, metin: "BID", ayrinti: "Kapanışta kanal künyesi okunmadı" },
      "kunye", "Kapanışta kanal künyesi okunmadı: “BID”"],
  ] as const)("OCR reddini bölüm durumunda okunur gösterir (%j)", async (ocrNedeni, tur, ileti) => {
    const { ajan, ep, onayla } = await kapidaBekle({ ocr: 1, ocrNedeni });
    expect((await onayla()).status).toBe(202);
    await u!.sira.bosalt();
    expect(await bolumOku()).toMatchObject({ asama: "ocr", durum: "hata", ocr: {
      durum: "ret", bulgular: [{ t: ocrNedeni.t, metin: ocrNedeni.metin, tur, ileti }],
    } });
    const kayit = JSON.parse(fs.readFileSync(path.join(ep, ".arayuz-uretim.json"), "utf8"));
    const hata = kayit.olaylar.findLast(({ tur }: { tur: string }) => tur === "hata");
    expect(hata.ileti).toContain(ileti);
    expect(hata.ileti).toContain("11 kare, 2,4 sn");
    expect(ajan.cagrilar.filter(({ asama }) => asama === "bid_sahne")).toHaveLength(2);
    expect(fs.existsSync(path.join(ep, "paket.json"))).toBe(false);
  });

  it("düşük güvenli onaysız satırın belirsiz olduğunu bölüm durumunda gösterir", async () => {
    const ocrNedeni = { tur: "onaysiz", t: 4.5, metin: "REKLAM", ayrinti: "Belirsiz yazı" };
    const { onayla } = await kapidaBekle({ ocr: 1, ocrNedeni });
    expect((await onayla()).status).toBe(202);
    await u!.sira.bosalt();
    expect(await bolumOku()).toMatchObject({ asama: "ocr", durum: "hata", ocr: {
      durum: "ret", bulgular: [{ t: 4.5, metin: "REKLAM", tur: "onaysiz", ileti: "Belirsiz yazı: “REKLAM” (4,5 sn)" }],
    } });
  });

  it("tek OCR düzeltmesinden sonra üretimi otomatik bitirir ve Cartesia'yı tekrar çağırmaz", async () => {
    const { ajan, onayla } = await kapidaBekle({ ocr: 1, ikinciOcr: 0 });
    expect((await onayla()).status).toBe(202);
    await u!.sira.bosalt();
    expect(await bolumOku()).toMatchObject({ durum: "bitti", ocr: { durum: "gecti", kip: "katman", bulgular: [],
      uyarilar: [{ tur: "bindirme_ocr", id: "prog", eksik: "Bir sözcük" }],
    } });
    expect(ajan.cagrilar.filter(({ asama }) => asama === "bid_sahne")).toHaveLength(2);
    expect(ucretliCagrilar()).toHaveLength(1);
    expect((await istek(`${BOLUM_UCU}/medya/ocr-ret-1`)).status).toBe(404);
  });

  it.each([{ ocrSha: "0".repeat(64) }, { karisimdaSahneDegissin: true }])(
    "denetlenen sahne SHA bağı bozulursa paket oluşturmaz (%j)", async (secenek) => {
      const { ep, onayla } = await kapidaBekle(secenek);
      expect((await onayla()).status).toBe(202);
      await u!.sira.bosalt();
      expect(await bolumOku()).toMatchObject({ durum: "hata", ocr: { durum: "yapilamadi" } });
      expect(fs.existsSync(path.join(ep, "paket.json"))).toBe(false);
      expect(ucretliCagrilar()).toHaveLength(1);
    },
  );

  it("metin düzeltmesi sırada beklerken dahi OCR sonucunu diskten temizler", async () => {
    const { ep, onayla } = await kapidaBekle({ ocr: 2 }, { bid_metin: [{ cikti: METIN }, { cikti: METIN }] });
    expect((await onayla()).status).toBe(202);
    await u!.sira.bosalt();
    expect((await bolumOku()).ocr.durum).toBe("yapilamadi");

    let bitir!: () => void;
    void u!.sira.ekle("test:beklet", () => new Promise<void>((coz) => { bitir = coz; }));
    try {
      expect((await istek(`${BOLUM_UCU}/metin-duzelt`, { not: "Metni düzelt" })).status).toBe(202);
      expect(await bolumOku()).toMatchObject({ durum: "sirada", ocr: null });
      expect(JSON.parse(fs.readFileSync(path.join(ep, ".arayuz-uretim.json"), "utf8")).ocr).toBeNull();
    } finally {
      bitir();
    }
    await u!.sira.bosalt();
    await u!.kapat();
    baslat();
    expect((await bolumOku()).ocr).toBeNull();
  });

  it("eski bölüm kaydını okur ve stil seçiminde önceki OCR sonucunu temizler", async () => {
    const { ep } = await bolumAc();
    const kayitYolu = path.join(ep, ".arayuz-uretim.json");
    const { ocr: _ocr, ...eskiKayit } = JSON.parse(fs.readFileSync(kayitYolu, "utf8"));
    fs.writeFileSync(kayitYolu, JSON.stringify(eskiKayit));
    expect(await bolumOku()).toMatchObject({ asama: "stil", durum: "bekliyor", ocr: null });

    const onceki = { durum: "gecti", zaman: TARIH, kare_sayisi: 11, bulgular: [] };
    fs.writeFileSync(kayitYolu, JSON.stringify({ ...eskiKayit, ocr: onceki }));
    expect((await bolumOku()).ocr).toEqual(onceki);
    expect((await stilSec()).status).toBe(200);
    await u!.sira.bosalt();
    expect((await bolumOku()).ocr).toBeNull();
    expect(JSON.parse(fs.readFileSync(kayitYolu, "utf8")).ocr).toBeNull();
  });

  it("yalnız kullanıcının onayıyla bölüm teslimini Gizli yükler ve bölüm anahtarını kaydeder", async () => {
    const kayitYolu = path.join(kok, "yuklemeler.jsonl");
    const env = {
      ANAHTAR_ZINCIRI: "bellek", MOTOR_YUKLEME_KAYDI: kayitYolu,
      GOOGLE_JETON_URL: "http://127.0.0.1:12345/token", YOUTUBE_YUKLEME_URL: "http://127.0.0.1:12345/upload",
    };
    const { ep, onayla } = await kapidaBekle({ env });
    const anahtarlar = anahtarZinciri(uygulamaEnv);
    anahtarlar.yaz("istemci", JSON.stringify({ client_id: "sahte-istemci", client_secret: "sahte-sir", kanallar: [YOUTUBE_KANAL] }));
    anahtarlar.yaz(`kanal:${YOUTUBE_KANAL}`, JSON.stringify({
      kanal_kimligi: YOUTUBE_KANAL, baslik: "Test Kanalı", etiket: "@test_kanali", client_id: "sahte-istemci", refresh_token: "sahte-jeton",
    }));
    const sahteGoogle = vi.fn(async (url: URL, istek: RequestInit) => {
      if (url.pathname === "/token") return Response.json({ access_token: "sahte-erisim" });
      if (url.pathname === "/upload/videos") {
        expect(JSON.parse(String(istek.body))).toMatchObject({
          status: { privacyStatus: "private", selfDeclaredMadeForKids: false, embeddable: true },
          snippet: { title: "The Pilot", description: expect.stringContaining("https://example.org/b"),
            tags: ["BeforeItDrops", "Çağla"], categoryId: "24", defaultLanguage: "en", defaultAudioLanguage: "en" },
        });
        return new Response(null, { headers: { location: "http://127.0.0.1:12345/session" } });
      }
      expect(url.pathname).toBe("/session");
      const parcalar: Uint8Array[] = [];
      for await (const parca of istek.body as unknown as AsyncIterable<Uint8Array>) parcalar.push(parca);
      expect(Buffer.concat(parcalar).toString()).toBe("youtube");
      return Response.json({ id: VIDEO_ID });
    });
    vi.stubGlobal("fetch", sahteGoogle);
    const yukle = (govde: object) => istek(`${BOLUM_UCU}/yukle`, govde);
    const durum = async () => (await istek(`${BOLUM_UCU}/yukleme`)).json();
    expect(await durum()).toMatchObject({ durum: "yok" });
    expect((await yukle({ onay: "baska" })).status).toBe(400);
    expect((await yukle({ onay: BOLUM })).status).toBe(409);
    expect((await onayla()).status).toBe(202);
    await u!.sira.bosalt();
    expect(sahteGoogle).not.toHaveBeenCalled();
    expect((await yukle({ onay: BOLUM, privacyStatus: "public" })).status).toBe(400);
    expect((await yukle({ onay: BOLUM, kanal_kimligi: "UC0000000000000000000000" })).status).toBe(400);
    const video = path.join(ep, "publish/youtube.mp4");
    fs.renameSync(video, video + ".sakla");
    fs.symlinkSync("instagram.mp4", video);
    expect((await yukle({ onay: BOLUM })).status).toBe(409);
    fs.renameSync(video + ".sakla", video);
    expect((await yukle({ onay: BOLUM })).status).toBe(202);
    const beklenen = { video_id: VIDEO_ID, url: `https://youtu.be/${VIDEO_ID}`, kanal: "@test_kanali", gorunurluk: "gizli", zaman: expect.any(String) };
    await vi.waitFor(async () => expect(await durum()).toEqual({ durum: "bitti", yuzde: 100, hata: null, yukleme: beklenen }));
    expect(yuklemeleriOku(kayitYolu).get(`bolum:${BID}:${BOLUM}`)).toEqual(beklenen);
    expect(await (await yukle({ onay: BOLUM })).json()).toMatchObject({ kod: "zaten_yuklendi" });
    expect((await yukle({ onay: BOLUM, yeniden: true })).status).toBe(202);
    await vi.waitFor(async () => expect(await durum()).toMatchObject({ durum: "bitti" }));
    await u!.kapat();
    baslat({}, env);
    expect(await durum()).toMatchObject({ durum: "bitti", yukleme: beklenen });
  });
});

describe("§4.24 animasyon iskeleti", () => {
  it("sınıfları listeler ve kesit kanalında animasyon uçlarını reddeder", async () => {
    baslat();
    const siniflar = (await (await istek(`${TABAN}/siniflar`)).json()).siniflar;
    expect(siniflar).toHaveLength(6);
    expect(siniflar).toContainEqual({ kimlik: "film-dizi", ad: "Film ve Dizi", program_adi: "Before the Premiere", acik: true });
    expect(siniflar).toContainEqual(expect.objectContaining({ kimlik: "siyaset", acik: false }));
    for (const yol of [`${TABAN}/siniflar`, `${TABAN}/oner`, `${TABAN}/seri`, "/api/bolum/x", "/api/bolum/x/olaylar"]) {
      const yanit = await istek(yol, undefined, "easter-egg-lab");
      expect(yanit.status).toBe(409);
      expect(await yanit.json()).toMatchObject({ kod: "uretim_turu" });
    }
    expect((await (await istek("/api/yetenekler")).json()).ozellikler).toContain("animasyon_hatti");
  });

  it("v3 envanterindeki beş animasyon örneği gerçek uç yanıtlarıyla eşleşir", async () => {
    const oneri = { etkinlik: ISTEK.etkinlik, tarih: "2027-01-05", tarih_kesin: true,
      kaynaklar: [{ url: "https://example.com/a" }, { url: "https://example.org/b" }], neden: "Takvim duyuruldu" };
    const { onayla } = await kapidaBekle({ okunusJson: JSON.stringify(OKUNUS) + "\n" }, { bid_oner: { cikti: { oneriler: [oneri] } } });
    expect((await istek(`${TABAN}/oner`, FILM)).status).toBe(202);
    await u!.sira.bosalt();
    expect((await onayla()).status).toBe(202);
    await u!.sira.bosalt();
    for (const [ad, yol] of Object.entries({
      "animasyon-siniflar": `${TABAN}/siniflar`, "animasyon-oner": `${TABAN}/oner`,
      "animasyon-seri": `${TABAN}/seri`, bolumler: "/api/bolumler", bolum: BOLUM_UCU,
    })) {
      const yanit = await istek(yol);
      expect(yanit.status).toBe(200);
      const govde = await yanit.json();
      for (const bolum of ad === "bolumler" ? govde.bolumler : []) {
        expect(bolum.guncelleme).toMatch(/^\d{4}-\d{2}-\d{2}T/);
        bolum.guncelleme = TARIH;
      }
      if (ad === "bolum") {
        expect(govde.ocr?.zaman).toMatch(/^\d{4}-\d{2}-\d{2}T/);
        govde.ocr.zaman = TARIH;
      }
      const ornek = JSON.parse(fs.readFileSync(new URL(`../ornekler/v3/${ad}.json`, import.meta.url), "utf8"));
      expect(govde).toEqual(ornek);
    }
  });

  it("Öner ortak sırada çalışır, öneriyi bölümler altında saklar ve zayıf tarihi kesin saymaz", async () => {
    const temel = { etkinlik: "Örnek", tarih: "2027-01-05", tarih_kesin: true, neden: "Takvim duyuruldu" };
    const oneriler = [
      { ...temel, kaynaklar: [{ url: "https://example.com/a" }, { url: "https://www.example.com/b" }] },
      { ...temel, kaynaklar: [{ url: "https://example.com/a" }, { url: "https://example.org/b" }] },
    ];
    const ajan = baslat({ bid_oner: { cikti: { oneriler } } });
    let bitir!: () => void;
    void u!.sira.ekle("test:beklet", () => new Promise<void>((coz) => { bitir = coz; }));
    try {
      expect((await istek(`${TABAN}/oner`, FILM)).status).toBe(202);
      expect(await (await istek(`${TABAN}/oner`)).json()).toMatchObject({ durum: "sirada", oneriler: [] });
      expect(ajan.cagrilar).toHaveLength(0);
      const kuyruk = await istek("/api/kuyruk", undefined, "easter-egg-lab");
      expect((await kuyruk.json()).bekleyenler).toEqual([]);
      expect((await istek("/api/kuyruk/sirala", { etiketler: [] }, "easter-egg-lab")).status).toBe(200);
      expect(fs.existsSync(path.join(bolumler, ".oner.json"))).toBe(false);
    } finally {
      bitir();
    }
    await u!.sira.bosalt();
    expect(await (await istek(`${TABAN}/oner`)).json()).toEqual({ durum: "hazir", oneriler: [
      { ...oneriler[0], tarih_kesin: false }, oneriler[1],
    ] });
    expect(fs.existsSync(path.join(bolumler, ".oner.json"))).toBe(true);
    expect(ajan.cagrilar.map((cagri) => cagri.asama)).toEqual(["bid_oner"]);
    expect(calistir).not.toHaveBeenCalled();
    await u!.kapat();
    baslat();
    expect(await (await istek(`${TABAN}/oner`)).json()).toMatchObject({ durum: "hazir", oneriler: expect.any(Array) });
  });

  it("Öner bütünlük ihlali sonrası sonuç yayımlamaz", async () => {
    baslat({ bid_oner: { cikti: { oneriler: [] }, dosyalar: { "kanallar/yeni/kanal.json": "{}" } } });
    expect((await istek(`${TABAN}/oner`, FILM)).status).toBe(202);
    await u!.sira.bosalt();
    expect(u!.butunluk.kilitli).toBe(true);
    expect(await (await istek(`${TABAN}/oner`)).json()).toEqual({
      durum: "hata", oneriler: [], hata: "ajan izinli alanın dışına dokundu",
    });
    expect(JSON.parse(fs.readFileSync(path.join(bolumler, ".oner.json"), "utf8"))).toMatchObject({ durum: "calisiyor", oneriler: [] });
  });

  it("Öner geçersiz kaynak adresinin nedenini yanıtta ve kalıcı kayıtta saklar", async () => {
    const oneriler = [{
      etkinlik: "Örnek", tarih: null, tarih_kesin: false, neden: "Tarih duyurulmadı",
      kaynaklar: [{ url: "http://example.com/a" }],
    }];
    baslat({ bid_oner: { cikti: { oneriler } } });
    expect((await istek(`${TABAN}/oner`, FILM)).status).toBe(202);
    await u!.sira.bosalt();

    const durum = await (await istek(`${TABAN}/oner`)).json();
    expect(durum).toEqual({
      durum: "hata", oneriler: [],
      hata: expect.stringMatching(/ajan çıktısı geçersiz.*oneriler\.0\.kaynaklar\.0\.url/),
    });

    await u!.kapat();
    baslat();
    expect(await (await istek(`${TABAN}/oner`)).json()).toEqual(durum);
  });

  it("kapsam sorularından plana gider, bölüm yalnız eşleşen onayla açılır ve SSE tekrar oynatılır", async () => {
    const ajan = baslat({ bid_seri: [{ cikti: SORULAR }, { cikti: PLAN }, { cikti: PLAN }] });
    expect((await istek(`${TABAN}/seri`, { ...ISTEK, kapsam: {} })).status).toBe(202);
    await u!.sira.bosalt();
    expect(await (await istek(`${TABAN}/seri`)).json()).toMatchObject({ durum: "soru_bekliyor", ...SORULAR, plan: null });
    const seri = await planIste();
    expect(seri).toBe("ornek-promiyer");
    const yol = `${TABAN}/seri/${seri}/onayla`;
    expect((await istek(yol, { onay: "yanlis" })).status).toBe(400);
    expect((await istek(yol, { onay: seri, cikarilan: [3] })).status).toBe(400);
    expect((await istek("/api/bolum/ornek-promiyer-1-cagla")).status).toBe(404);
    expect(calistir).not.toHaveBeenCalled();

    expect((await istek(yol, { onay: seri, cikarilan: [2] })).status).toBe(200);
    const bolum = "ornek-promiyer-1-cagla";
    expect(calistir.mock.calls.map(([komut, argv]) => [komut, argv])).toEqual([
      [python, [path.join(depo, "animasyon/araclar/yeni_bolum.py"), BID, bolum, "--sinif", "film-dizi"]],
    ]);
    expect(await (await istek(`/api/bolum/${bolum}`)).json()).toMatchObject({
      bolum, kanal: BID, sinif: "film-dizi", asama: "arastirma", stil: { secim: null },
    });
    expect((await istek("/api/bolum/ornek-promiyer-2-ornek")).status).toBe(404);

    const akisYolu = `/api/bolum/${bolum}/olaylar`;
    const akis = await istek(`${akisYolu}?sonra=9`, undefined, BID, { "Last-Event-ID": "0" });
    expect(akis.headers.get("Content-Type")).toContain("text/event-stream");
    const okuyucu = akis.body!.getReader();
    expect(new TextDecoder().decode((await okuyucu.read()).value)).toMatch(/^id: 1\nevent: olay\ndata: /);
    await okuyucu.cancel();
    const tekrar = await istek(`${akisYolu}?sonra=99`);
    const sonraki = tekrar.body!.getReader();
    expect(new TextDecoder().decode((await sonraki.read()).value)).toBe(": kalp atışı\n\n");
    await sonraki.cancel();

    expect(await planIste()).toBe("ornek-promiyer-2");
    expect(ajan.cagrilar.map((cagri) => cagri.asama)).toEqual(["bid_seri", "bid_seri", "bid_seri"]);
  });

  it("uzun etkinlik adlarında seri son ekini bölüm kimliğinde korur", async () => {
    baslat({ bid_seri: { cikti: PLAN } });
    const girdi = { ...ISTEK, etkinlik: "Çok uzun etkinlik ".repeat(8) };
    const birinci = await planIste(girdi);
    const ikinci = await planIste(girdi);
    expect(ikinci).toMatch(/-2$/);
    for (const seri of [birinci, ikinci]) {
      expect(seri).toMatch(/^[a-z0-9][a-z0-9-]{0,63}$/);
      const r = await istek(`${TABAN}/seri/${seri}/onayla`, { onay: seri, cikarilan: [2] });
      expect(r.status).toBe(200);
      const { bolumler: acilanlar } = await r.json();
      expect(acilanlar[0]).toMatch(new RegExp(`^${seri}-1-c`));
      expect(acilanlar[0].length).toBeLessThanOrEqual(61);
    }
  });

  it("kapalı sınıfı POST'larda ve önceden saklanmış kayıtlarda reddeder", async () => {
    baslat({ bid_seri: { cikti: PLAN }, bid_oner: { cikti: { oneriler: [] } } });
    const seri = await planIste();
    await istek(`${TABAN}/oner`, FILM);
    await u!.sira.bosalt();
    const bolum = "eski-bolum";
    fs.mkdirSync(path.join(bolumler, bolum));
    fs.writeFileSync(path.join(bolumler, bolum, "bolum.json"), JSON.stringify({ kanal: BID, bolum, sinif: "film-dizi", olusturuldu: TARIH }));

    await u!.kapat();
    const kanalYolu = path.join(bolumler, "..", "kanal.json");
    const kanal = JSON.parse(fs.readFileSync(kanalYolu, "utf8"));
    kanal.siniflar["film-dizi"].acik = false;
    fs.writeFileSync(kanalYolu, JSON.stringify(kanal));
    const ajan = baslat();
    for (const [yol, govde] of [
      [`${TABAN}/oner`, FILM], [`${TABAN}/seri`, ISTEK],
      [`${TABAN}/oner`, undefined], [`${TABAN}/seri`, undefined],
      [`${TABAN}/seri/${seri}/onayla`, { onay: seri }],
      [`/api/bolum/${bolum}`, undefined], [`/api/bolum/${bolum}/olaylar`, undefined],
    ] as const) {
      const yanit = await istek(yol, govde);
      expect(yanit.status, yol).toBe(409);
      expect(await yanit.json()).toMatchObject({ kod: "sinif_kapali" });
    }
    expect(ajan.cagrilar).toHaveLength(0);
    expect(calistir).not.toHaveBeenCalled();
  });

  it.each([[1, 409], [2, 500]] as const)("yeni_bolum.py çıkış %i hatasını HTTP %i ile açıklar", async (kod, durum) => {
    calistir.mockResolvedValueOnce({ kod, out: "", err: "betik hatası" });
    baslat({ bid_seri: { cikti: PLAN } });
    const seri = await planIste();
    const r = await istek(`${TABAN}/seri/${seri}/onayla`, { onay: seri });
    expect(r.status).toBe(durum);
    expect(await r.json()).toMatchObject({ hata: expect.stringContaining(`çıkış ${kod}`) });
    expect(calistir).toHaveBeenCalledTimes(1);
  });

  it("var olan bölümü korur, eksik Python için açık hata döndürür ve kısmi açılış sürdürülür", async () => {
    baslat({ bid_seri: { cikti: PLAN } });
    const seri = await planIste();
    const yol = `${TABAN}/seri/${seri}/onayla`;
    const varOlan = path.join(bolumler, `${seri}-2-ornek`);
    fs.mkdirSync(varOlan);
    fs.writeFileSync(path.join(varOlan, "koru.txt"), "önceden var");
    expect((await istek(yol, { onay: seri })).status).toBe(409);
    expect(fs.readFileSync(path.join(varOlan, "koru.txt"), "utf8")).toBe("önceden var");
    expect(calistir).not.toHaveBeenCalled();
    fs.rmSync(varOlan, { recursive: true });
    fs.unlinkSync(python);
    const eksik = await istek(yol, { onay: seri });
    expect(eksik.status).toBe(500);
    expect(await eksik.json()).toMatchObject({ hata: expect.stringContaining(".venv/bin/python") });
    fs.writeFileSync(python, "", { mode: 0o755 });

    const ac = calistir.getMockImplementation()!;
    calistir.mockImplementationOnce(ac).mockResolvedValueOnce({ kod: 2, out: "", err: "" });
    expect((await istek(yol, { onay: seri })).status).toBe(500);
    await u!.kapat();
    baslat();
    expect((await istek(yol, { onay: seri })).status).toBe(200);
    expect(calistir.mock.calls.map(([, argv]) => argv[2])).toEqual([`${seri}-1-cagla`, `${seri}-2-ornek`, `${seri}-2-ornek`]);
  });

  it("okunamayan bölümün künyesi düzeldiğinde yalnız aynı seri ve sınıftaki bölümü kayda alır", async () => {
    const kanalYolu = path.join(bolumler, "..", "kanal.json");
    const kanal = JSON.parse(fs.readFileSync(kanalYolu, "utf8"));
    kanal.siniflar.spor.acik = true;
    fs.writeFileSync(kanalYolu, JSON.stringify(kanal));
    baslat({ bid_seri: { cikti: PLAN } });
    const seri = await planIste();
    const bolum = `${seri}-1-cagla`;
    const hedef = path.join(bolumler, bolum);
    const kunyeYolu = path.join(hedef, "bolum.json");
    const onayYolu = `${TABAN}/seri/${seri}/onayla`;
    const kunye = { kanal: BID, bolum, sinif: FILM.sinif, olusturuldu: TARIH };
    const ac = calistir.getMockImplementation()!;
    calistir.mockImplementationOnce(async (...argumanlar) => {
      const sonuc = await ac(...argumanlar);
      fs.writeFileSync(kunyeYolu, "{");
      return sonuc;
    });
    const okunamadi = await istek(onayYolu, { onay: seri });
    expect(okunamadi.status).toBe(500);
    expect(await okunamadi.json()).toMatchObject({ hata: expect.stringContaining("geçerli bir bölüm kaydı") });

    for (const fark of [{ bolum: `diger-${bolum}` }, { sinif: "spor" }, { kanal: "diger-kanal" }]) {
      const baskaKunye = JSON.stringify({ ...kunye, ...fark });
      fs.writeFileSync(kunyeYolu, baskaKunye);
      const cakisma = await istek(onayYolu, { onay: seri });
      expect(cakisma.status).toBe(409);
      expect(await cakisma.json()).toMatchObject({ hata: `bölüm zaten var: ${bolum}` });
      expect(fs.readFileSync(kunyeYolu, "utf8")).toBe(baskaKunye);
      expect(calistir).toHaveBeenCalledTimes(1);
    }

    const duzelenKunye = JSON.stringify(kunye, null, 2);
    fs.writeFileSync(kunyeYolu, duzelenKunye);
    await u!.kapat();
    baslat();
    const onay = await istek(onayYolu, { onay: seri });
    expect(onay.status).toBe(200);
    expect(await onay.json()).toEqual({ seri, bolumler: [bolum, `${seri}-2-ornek`] });
    expect(calistir.mock.calls.map(([, argv]) => argv[2])).toEqual([bolum, `${seri}-2-ornek`]);
    expect(fs.readFileSync(kunyeYolu, "utf8")).toBe(duzelenKunye);
  });
});
