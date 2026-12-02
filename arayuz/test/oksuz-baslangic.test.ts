import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { uygulamaKur } from "../src/ana.js";
import type { Ajan } from "../src/ajan.js";
import { isOku, isYaz } from "../src/durum.js";
import { ADIMLAR, type IsKaydi } from "../src/tipler.js";
import { kokleriCoz } from "../src/yollar.js";

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
const ENJEKTE: Ajan = { calistir: () => Promise.reject(new Error("bu testte çağrılmaz")) };
const temizlik: string[] = [];
afterEach(() => {
  for (const d of temizlik.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function kokKur(): Record<string, string> {
  const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "oksuz-")));
  temizlik.push(t);
  for (const d of ["depo", "isler", "kuyruk", "inceleme", "kesif"]) fs.mkdirSync(path.join(t, d), { recursive: true });
  fs.copyFileSync(path.join(SRC, "..", "..", "ayar.json"), path.join(t, "depo", "ayar.json"));
  const kok = (a: string): string => path.join(t, a);
  return { MOTOR_DEPO: kok("depo"), MOTOR_ISLER: kok("isler"), MOTOR_KUYRUK: kok("kuyruk"), MOTOR_INCELEME: kok("inceleme"), MOTOR_KESIF: kok("kesif"), MOTOR_ISLENEN: kok("islenen.jsonl"), HOME: "/h", ARAYUZ_TEST: "1" };
}

function calisanIs(): IsKaydi {
  return {
    aday: "a1", oyun: { ad: "GTA 6", kisa_ad: "GTA 6", takma_adlar: ["GTA VI"], yayinci: null }, tur: "t", baslik: "b", kesif: "k1", asama: "uretim", durum: "calisiyor",
    adimlar: Object.fromEntries(ADIMLAR.map((a) => [a, "bekliyor"])) as IsKaydi["adimlar"], onayli_metin_sha: null, cekimler_sha: null, metin_uyarilari: [],
    geri_donus_nedeni: null, kare_uyarilari: [], oturum: null, kontrol_turu: 0, hata: null, olusturma: "2026-01-01T00:00:00.000Z", guncelleme: "2026-01-01T00:00:00.000Z", paket: null,
  } as IsKaydi;
}

const bekle = (ms = 20): Promise<void> => new Promise((c) => setTimeout(c, ms));

describe("açılışta öksüz seslendir beklemesi", () => {
  it("bekleme çözülmeden kuyruğa giren iş başlamaz; çözülünce calisiyor işler yarida olur", async () => {
    const env = kokKur();
    let coz!: () => void;
    const bitti = new Promise<void>((c) => (coz = c));
    const u = uygulamaKur({ env, ajan: ENJEKTE, diskBosGb: () => 9, oksuz: { varMi: () => true, bitsin: () => bitti } });
    try {
      isYaz(u.k, "is1", calisanIs());
      let basladi = false;
      void u.sira.ekle("is:deneme", async () => void (basladi = true));
      await bekle();
      expect(basladi).toBe(false); // (a)
      expect(isOku(u.k, "is1")!.durum).toBe("calisiyor"); // henüz işaretlenmedi
      coz();
      await u.sira.bosalt();
      expect(basladi).toBe(true);
      expect(isOku(u.k, "is1")!.durum).toBe("yarida"); // (b)
      expect(u.ozet.isler).toBe(1);
    } finally {
      await u.kapat();
    }
  });

  it("bekleme sürerken kapat() tamamlanır (sinyal bekleyene ulaşır)", async () => {
    const env = kokKur();
    let sinyalAlindi = false;
    const u = uygulamaKur({
      env,
      ajan: ENJEKTE,
      diskBosGb: () => 9,
      oksuz: {
        varMi: () => true,
        bitsin: (sinyal) =>
          new Promise<void>((c) => {
            sinyal.addEventListener("abort", () => {
              sinyalAlindi = true;
              c();
            });
          }),
      },
    });
    await bekle(); // bekleme başladı
    const t0 = Date.now();
    await u.kapat();
    expect(sinyalAlindi).toBe(true);
    expect(Date.now() - t0).toBeLessThan(2500); // zaman aşımına (3 sn) kalmadan
  });

  it("enjeksiyon ürün yolunda açılamaz: ana.ts ortam değişkeninden okumaz, main() vermez", () => {
    const ana = fs.readFileSync(path.join(SRC, "ana.ts"), "utf8");
    expect(ana.slice(ana.indexOf("function main()"))).not.toContain("oksuz");
    expect(ana).not.toMatch(/env\.[A-Z_]*OKSUZ/);
  });

  it.skipIf(process.platform !== "darwin")("kapanış ön koşuyu da iptal eder; asıl gövdesi başlamaz", async () => {
    const env = kokKur();
    env.SHORTS_HAZIRLIK = path.join(path.dirname(env.MOTOR_ISLER!), "hazirlik");
    fs.writeFileSync(path.join(env.MOTOR_ISLER!, ".arayuz-uretim.json"), JSON.stringify({ ayni_konu_en_cok: 1, paralel: true }));
    const u = uygulamaKur({ env, ajan: ENJEKTE, diskBosGb: () => 9 });
    const asil = vi.fn(async () => {});
    const ajan = u.sira.ekle("is:a", async (sinyal) => {
      void u.sira.ajanda(true);
      if (!sinyal.aborted) await new Promise<void>((coz) => sinyal.addEventListener("abort", () => coz(), { once: true }));
      await u.sira.ajanda(false);
    });
    let onSinyal: AbortSignal | undefined;
    let serbest!: () => void;
    const motor = new Promise<void>((coz) => { serbest = coz; });
    const ikinci = u.sira.ekle("is:b", asil, { onKosu: async (sinyal) => {
      onSinyal = sinyal;
      sinyal.addEventListener("abort", serbest, { once: true });
      await motor;
      return "duraklat";
    } }).catch((h: unknown) => h);
    try {
      await bekle();
      expect(onSinyal).toBeDefined();
      const kapandi = u.kapat();
      expect(onSinyal?.aborted).toBe(true);
      await kapandi;
      expect(await ikinci).toMatchObject({ name: "Cakisma" });
      expect(asil).not.toHaveBeenCalled();
    } finally {
      serbest();
      await u.kapat();
      await Promise.all([ajan, ikinci]);
    }
  });

  it.each([undefined, false])("uretim.paralel %s iken yuva açılmaz", async (paralel) => {
    const env = kokKur();
    env.SHORTS_HAZIRLIK = path.join(path.dirname(env.MOTOR_ISLER!), "hazirlik");
    fs.writeFileSync(path.join(env.MOTOR_ISLER!, ".arayuz-uretim.json"), JSON.stringify({ ayni_konu_en_cok: 1, paralel }));
    const u = uygulamaKur({ env, ajan: ENJEKTE, diskBosGb: () => 9 });
    const onKosu = vi.fn(async () => "duraklat" as const);
    try {
      const ajan = u.sira.ekle("is:a", async () => {
        void u.sira.ajanda(true);
        await bekle();
        await u.sira.ajanda(false);
      });
      const ikinci = u.sira.ekle("is:b", async () => {}, { onKosu });
      await Promise.all([ajan, ikinci]);
      expect(onKosu).not.toHaveBeenCalled();
      expect(fs.existsSync(env.SHORTS_HAZIRLIK)).toBe(false);
    } finally {
      await u.kapat();
    }
  });
});


describe("açılışta iş taşımasını kurtarma", () => {
  it.each(["yarım", "tamam", "ilk rename yapılmadı", "bozuk", "düşük disk", "hazırlık kökü taşındı", "hazırlık kökü çözülemiyor", "hazırlık yolu geçersiz", "silme günlüğü", "silinmiş dizin", "silinmiş dizin ve düşük disk", "yalnız varyant silinmiş", "önceki silmeden kalan dizin", "taşımayla aynı zamanlı silinmiş dizin"])("%s", async (kip) => {
    const env = kokKur();
    const k = kokleriCoz(env);
    env.SHORTS_HAZIRLIK = path.join(path.dirname(k.isler), "hazirlik");
    const alan = path.join(env.SHORTS_HAZIRLIK, "film-123-abcdef");
    const hazirlik = path.join(alan, "isler", "film");
    const asil = path.join(k.isler, "film");
    const zaman = Date.parse("2026-12-02T01:22:00.000Z");
    const eskiAd = `.tasinan-film-${zaman}`;
    const eski = path.join(k.isler, eskiAd);
    const gunluk = path.join(k.isler, ".tasima-film.json");
    const artikAlan = path.join(env.SHORTS_HAZIRLIK, "diger-456-abcdef");
    const artikEski = path.join(k.isler, ".tasinan-diger-456");
    fs.mkdirSync(artikAlan, { recursive: true });
    fs.mkdirSync(artikEski);
    fs.mkdirSync(path.join(alan, "kuyruk"), { recursive: true });
    if (kip !== "tamam") fs.mkdirSync(hazirlik, { recursive: true });
    if (kip === "tamam" || kip === "ilk rename yapılmadı" || kip === "bozuk") {
      isYaz(k, "film", { ...calisanIs(), baslik: kip === "tamam" ? "taşınan" : "özgün" });
    }
    if (kip !== "ilk rename yapılmadı") {
      isYaz(k, "yedek", { ...calisanIs(), baslik: "özgün" });
      fs.renameSync(path.join(k.isler, "yedek"), eski);
    }
    fs.writeFileSync(gunluk, kip === "bozuk" ? "{" : JSON.stringify({
      ad: "film", hazirlik: kip === "hazırlık yolu geçersiz" ? null : hazirlik, eski: path.join("isler", eskiAd), zaman,
    }));

    const silinmis = ["silme günlüğü", "silinmiş dizin", "silinmiş dizin ve düşük disk"].includes(kip);
    const dusukDisk = ["düşük disk", "silinmiş dizin ve düşük disk"].includes(kip);
    const asilKok = env.SHORTS_HAZIRLIK;
    if (kip.startsWith("hazırlık kökü")) {
      env.SHORTS_HAZIRLIK = `${asilKok}-yeni`;
      if (kip === "hazırlık kökü çözülemiyor") fs.symlinkSync(env.SHORTS_HAZIRLIK, env.SHORTS_HAZIRLIK);
    }
    if (kip === "silme günlüğü") {
      fs.writeFileSync(path.join(k.isler, ".silme-film.json"), JSON.stringify({ ad: "film", hedefler: [], zaman }));
    }
    if (["silinmiş dizin", "silinmiş dizin ve düşük disk", "yalnız varyant silinmiş"].includes(kip)) {
      const silinen = kip === "yalnız varyant silinmiş" ? "film-v-1" : "film";
      fs.mkdirSync(path.join(k.isler, `.silinen-${silinen}-2026-12-02T01:23:00.000Z`));
    }
    if (kip === "önceki silmeden kalan dizin") fs.mkdirSync(path.join(k.isler, ".silinen-film-2026-12-02T01:21:00.000Z"));
    if (kip === "taşımayla aynı zamanlı silinmiş dizin") fs.mkdirSync(path.join(k.isler, `.silinen-film-${zaman}`));

    const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
    const u = uygulamaKur({ env, ajan: ENJEKTE, diskBosGb: () => dusukDisk ? 1.99 : 2 });
    try {
      if (silinmis) expect(fs.existsSync(asil)).toBe(false);
      else expect(isOku(k, "film")).toMatchObject({ baslik: kip === "tamam" ? "taşınan" : "özgün", durum: "yarida" });
      expect(fs.existsSync(gunluk)).toBe(kip === "bozuk" || dusukDisk);
      expect(fs.existsSync(alan)).toBe(dusukDisk || env.SHORTS_HAZIRLIK !== asilKok || kip === "hazırlık yolu geçersiz");
      expect(fs.existsSync(artikAlan)).toBe(dusukDisk || env.SHORTS_HAZIRLIK !== asilKok);
      expect(fs.existsSync(artikEski)).toBe(dusukDisk);
      expect(fs.existsSync(eski)).toBe(false);
      if (kip === "bozuk") expect(uyari).toHaveBeenCalledWith(expect.stringContaining("taşıma günlüğü"));
      if (dusukDisk) expect(uyari).toHaveBeenCalledWith(expect.stringContaining("2 GB"));
    } finally {
      await u.kapat();
      uyari.mockRestore();
    }
  });

  it.each(["günlük", "dizin"])("eski kopya silinemezse sonraki açılış için silme kanıtı kalır (%s)", async (kip) => {
    const env = kokKur();
    const k = kokleriCoz(env);
    const eskiAd = ".tasinan-film-123";
    const eski = path.join(k.isler, eskiAd);
    const asil = path.join(k.isler, "film");
    const silme = path.join(k.isler, kip === "günlük" ? ".silme-film.json" : ".silinen-film-124");
    const gunluk = path.join(k.isler, ".tasima-film.json");
    fs.mkdirSync(eski);
    if (kip === "günlük") fs.writeFileSync(silme, JSON.stringify({ ad: "film", hedefler: [], zaman: 123 }));
    else fs.mkdirSync(silme);
    fs.writeFileSync(gunluk, JSON.stringify({
      ad: "film", eski: path.join("isler", eskiAd), zaman: 123,
      hazirlik: path.join(`${k.isler}-hazirlik`, "film-123-abcdef", "isler", "film"),
    }));

    const rm = fs.rmSync;
    const engel = vi.spyOn(fs, "rmSync").mockImplementation((hedef, secenek) => {
      if (hedef === eski) throw new Error("sahte silme hatası");
      rm(hedef, secenek);
    });
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
    const ac = () => uygulamaKur({ env, ajan: ENJEKTE, diskBosGb: () => 2 });
    try {
      await ac().kapat();
      expect(fs.existsSync(asil)).toBe(false);
      for (const yol of [eski, silme, gunluk]) expect(fs.existsSync(yol)).toBe(true);
      engel.mockRestore();
      await ac().kapat();
      for (const yol of [asil, eski, silme, gunluk]) expect(fs.existsSync(yol)).toBe(false);
    } finally {
      engel.mockRestore();
      uyari.mockRestore();
    }
  });
});
