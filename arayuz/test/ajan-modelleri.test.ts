import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { AjanModelleri, MODEL_KAYDI_ADI } from "../src/ajan-modelleri.js";
import { GecersizGirdi } from "../src/hatalar.js";
import { Sira } from "../src/sira.js";

const OPUS = "claude-opus-5-5";
const SONNET = "claude-sonnet-5-5";
const HAIKU = "claude-haiku-5-5";
const bekle = (ms: number) => new Promise<void>((c) => setTimeout(c, ms));

let isler: string;
let sira: Sira;
let kayit: string;
const yeni = () => new AjanModelleri({ isler, sira });

beforeEach(() => {
  isler = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "modeller-")));
  kayit = path.join(isler, MODEL_KAYDI_ADI);
  sira = new Sira();
});

describe("AjanModelleri", () => {
  it("varsayilanlar", () => {
    const m = yeni();
    const d = m.durum();
    expect(m.acilisUyarisi).toBeNull();
    expect(d.genel).toBe(OPUS);
    expect(Object.values(d.asamalar).every((v) => v === null)).toBe(true);
    expect(Object.keys(d.asamalar)).toHaveLength(21);
    expect(d.asamalar).toMatchObject({ pa_arastirma: null, pa_stil: null, pa_metin: null, pa_dogrula: null, pa_sahne: null, pa_yayin: null });
    expect(Object.values(d.gecerli).every((v) => v === OPUS)).toBe(true);
    expect(d.asama_adlari.kurgu_bak).toBe("Son bakış");
    expect(d.modeller).toHaveLength(3);
  });

  it("asama_modeli_gecerliyi_ezer", () => {
    const m = yeni();
    m.ayarla({ asamalar: { metin_denetle: HAIKU } });
    expect(m.coz("metin_denetle")).toBe(HAIKU);
    expect(m.coz("metin")).toBe(OPUS);
    m.ayarla({ asamalar: { metin_denetle: null } });
    expect(m.coz("metin_denetle")).toBe(OPUS);
  });

  it("kismi_guncelleme", () => {
    const m = yeni();
    m.ayarla({ asamalar: { kurgu: HAIKU } });
    const d = m.ayarla({ genel: SONNET });
    expect(d.genel).toBe(SONNET);
    expect(d.asamalar.kurgu).toBe(HAIKU);
    expect(d.gecerli.metin).toBe(SONNET);
  });

  it("bilinmeyen_reddedilir_degismez", () => {
    const m = yeni();
    m.ayarla({ genel: SONNET });
    const once = m.durum();
    expect(() => m.ayarla({ genel: "gpt-5" })).toThrow(GecersizGirdi);
    expect(() => m.ayarla({ asamalar: { render: HAIKU } })).toThrow(GecersizGirdi);
    expect(() => m.ayarla({ genel: HAIKU, asamalar: { metin: "gpt-5" } })).toThrow(/bilinmeyen model: gpt-5/);
    expect(() => m.ayarla({ asamalar: { ["x".repeat(100)]: null } })).toThrow(`bilinmeyen aşama: ${"x".repeat(64)}`);
    expect(m.durum()).toEqual(once);
  });

  it("sira_bosken_hemen_yazar", () => {
    const m = yeni();
    m.ayarla({ genel: SONNET, asamalar: { kurgu: HAIKU, metin: null } });
    expect(JSON.parse(fs.readFileSync(kayit, "utf8"))).toEqual({ genel: SONNET, asamalar: { kurgu: HAIKU } });
    const y = yeni();
    expect(y.acilisUyarisi).toBeNull();
    expect(y.durum()).toEqual(m.durum());
    expect(fs.readdirSync(isler)).toEqual([MODEL_KAYDI_ADI]);
  });

  it("kosu_sirasinda_kayit_ertelenir", async () => {
    const m = yeni();
    const is = sira.ekle("is:x", async () => bekle(200));
    expect(sira.calisan()).toBe("is:x");
    m.ayarla({ genel: SONNET });
    m.ayarla({ asamalar: { kurgu: HAIKU } });
    expect(fs.existsSync(kayit)).toBe(false);
    expect(m.coz("kurgu")).toBe(HAIKU);
    expect(m.coz("metin")).toBe(SONNET);
    expect(sira.bekleyenler().filter((e) => e === "yaz:ajan-modelleri")).toHaveLength(1);
    await is;
    await sira.bosalt();
    expect(JSON.parse(fs.readFileSync(kayit, "utf8"))).toEqual({ genel: SONNET, asamalar: { kurgu: HAIKU } });
    // yazım sonrası yeni ayar yine kuyruğa girebilir
    m.ayarla({ genel: HAIKU });
    expect(JSON.parse(fs.readFileSync(kayit, "utf8")).genel).toBe(HAIKU);
  });

  it("yazim_hatasi_bellegi_bozmaz_sonra_yeniden_dener", () => {
    const m = yeni();
    fs.mkdirSync(kayit); // hedef dizin: rename başarısız olur
    m.ayarla({ genel: SONNET });
    expect(m.coz("metin")).toBe(SONNET);
    fs.rmdirSync(kayit);
    m.ayarla({ asamalar: { kurgu: HAIKU } });
    expect(JSON.parse(fs.readFileSync(kayit, "utf8"))).toEqual({ genel: SONNET, asamalar: { kurgu: HAIKU } });
  });

  it("bozuk_dosya_uyari", () => {
    fs.writeFileSync(kayit, "{");
    const m = yeni();
    expect(m.acilisUyarisi).toBe("ajan model kaydı okunamadı; varsayılanlar kullanılıyor");
    expect(m.durum().genel).toBe(OPUS);
    fs.rmSync(kayit);
    fs.writeFileSync(path.join(isler, "hedef"), JSON.stringify({ genel: SONNET, asamalar: {} }));
    fs.symlinkSync(path.join(isler, "hedef"), kayit);
    const b = yeni();
    expect(b.acilisUyarisi).not.toBeNull();
    expect(b.durum().genel).toBe(OPUS);
  });

  it("semaya_uymayan_dosya_uyari", () => {
    for (const j of [{ genel: "gpt-5", asamalar: {} }, { genel: OPUS, asamalar: { render: HAIKU } }, { genel: OPUS, asamalar: {}, ek: 1 }, { asamalar: {} }]) {
      fs.writeFileSync(kayit, JSON.stringify(j));
      const m = yeni();
      expect(m.acilisUyarisi).not.toBeNull();
      expect(m.durum().genel).toBe(OPUS);
    }
  });
});
