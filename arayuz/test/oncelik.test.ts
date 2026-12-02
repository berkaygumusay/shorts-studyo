import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kesitKanaliYaz } from "./yardimci/kanal.js";
import { uygulamaKur, type Uygulama } from "../src/ana.js";

const NORMAL = { kip: "normal", aciklama: "Üretim düşük öncelikle çalışır; boştaki bilgisayarda hız değişmez, başka işler önceliklidir." };
const SESSIZ = { kip: "sessiz", aciklama: "Bilgisayar akıcı kalır ama üretim yaklaşık 3 kat yavaşlar (arka plan önceliği)." };

let kok: string;
let kayit: string;
let sunucu: Uygulama;
let cerez: string;

function kur(): void {
  sunucu = uygulamaKur({
    env: { MOTOR_DEPO: kok, ARAYUZ_TEST: "1", MOTOR_MUZIK: path.join(kok, "muzik") },
    ajan: { calistir: async () => { throw new Error("ajan çalışmamalı"); } },
    diskBosGb: () => 50,
  });
  cerez = sunucu.oturum.degistir(sunucu.oturum.tekKullanimlik)!;
}

function istek(girdi?: object): Promise<Response> {
  const headers = { Host: `127.0.0.1:${sunucu.port}`, Cookie: `arayuz_oturum=${cerez}` };
  return Promise.resolve(sunucu.app.request("/api/oncelik", girdi === undefined ? { headers } : {
    method: "POST",
    headers: { ...headers, "X-Arayuz": "1", "Content-Type": "application/json" },
    body: JSON.stringify(girdi),
  }));
}

async function durum(beklenen: typeof NORMAL): Promise<void> {
  const yanit = await istek();
  expect(yanit.status).toBe(200);
  expect(await yanit.json()).toEqual(beklenen);
}

beforeEach(() => {
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "oncelik-")));
  kesitKanaliYaz(kok);
  for (const dizin of ["isler", "kuyruk", "inceleme", "kesif", "deneme"]) fs.mkdirSync(path.join(kok, dizin));
  fs.writeFileSync(path.join(kok, "ayar.json"), JSON.stringify({ turler: {}, kara_liste: { spoiler: [], ciplak: [], supheli: [] } }));
  kayit = path.join(kok, "isler", ".arayuz-oncelik.json");
  kur();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await sunucu?.kapat();
  fs.rmSync(kok, { recursive: true, force: true });
});

describe("motor önceliği API'si", () => {
  it("dosya yoksa normal döner", async () => {
    await durum(NORMAL);
    expect(fs.existsSync(kayit)).toBe(false);
  });

  it("sessiz seçimini döndürür ve yeniden açılış için yalnız kipi yazar", async () => {
    const yanit = await istek({ kip: "sessiz" });
    expect(yanit.status).toBe(200);
    expect(await yanit.json()).toEqual(SESSIZ);
    await durum(SESSIZ);
    expect(JSON.parse(fs.readFileSync(kayit, "utf8"))).toEqual({ kip: "sessiz" });
    expect(fs.readdirSync(path.dirname(kayit)).filter((ad) => ad.startsWith(".arayuz-oncelik"))).toEqual([".arayuz-oncelik.json"]);
    await sunucu.kapat();
    kur();
    await durum(SESSIZ);
  });

  it.each(["{", '{"kip":"hızlı"}'])("bozuk kayıt (%s) normal sayılır", async (icerik) => {
    await sunucu.kapat();
    fs.writeFileSync(kayit, icerik);
    kur();
    await durum(NORMAL);
  });

  it.each([{ kip: "hızlı" }, { kip: "sessiz", ekstra: true }])("geçersiz gövdeyi 400 ile reddeder (%j)", async (girdi) => {
    expect((await istek(girdi)).status).toBe(400);
    await durum(NORMAL);
    expect(fs.existsSync(kayit)).toBe(false);
  });

  it("bütünlük kilitliyken POST 423 döner ve GET okunabilir", async () => {
    sunucu.butunluk.kilitle("test");
    expect((await istek({ kip: "sessiz" })).status).toBe(423);
    await durum(NORMAL);
    expect(fs.existsSync(kayit)).toBe(false);
  });

  it("korumalı koşu sırasında belleği, sıra boşalınca diski günceller", async () => {
    const kosu = sunucu.sira.ekle("is:deneme", () => sunucu.butunluk.korumali([], async () => {
      for (const kip of ["sessiz", "normal", "sessiz"]) {
        expect((await istek({ kip })).status).toBe(200);
        expect(fs.existsSync(kayit)).toBe(false);
      }
      await durum(SESSIZ);
    }));
    await kosu;
    await sunucu.sira.bosalt();
    expect(JSON.parse(fs.readFileSync(kayit, "utf8"))).toEqual({ kip: "sessiz" });
  });

  it("oncelik adlı iş silinirken bekleyen ayar yazımı korunur", async () => {
    const kosu = sunucu.sira.ekle("is:deneme", async () => {
      const silme = sunucu.sira.ekle("sil:oncelik", async () => sunucu.is.unut("oncelik"));
      expect((await istek({ kip: "sessiz" })).status).toBe(200);
      return { silme };
    });
    await (await kosu).silme;
    await sunucu.sira.bosalt();
    expect(JSON.parse(fs.readFileSync(kayit, "utf8"))).toEqual({ kip: "sessiz" });
  });

  it("gerçek motor çalıştırıcısı yeni kipi bir sonraki komutta okur", async () => {
    fs.mkdirSync(path.join(sunucu.k.isler, "deneme"));
    const motor = path.join(kok, "motor.sh");
    const iz = path.join(kok, "motor-izi");
    fs.writeFileSync(motor, '#!/bin/sh\nprintf "%s %s\\n" "$1" "$2" >> motor-izi\n', { mode: 0o700 });
    const eris = fs.accessSync;
    const erisim = vi.spyOn(fs, "accessSync").mockImplementation((...arg) => {
      if (arg[0] === "/usr/sbin/taskpolicy") throw Object.assign(new Error("yok"), { code: "ENOENT" });
      eris(...arg);
    });
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
    await sunucu.motor.kur("deneme");
    expect(erisim).not.toHaveBeenCalledWith("/usr/sbin/taskpolicy", fs.constants.X_OK);
    expect((await istek({ kip: "sessiz" })).status).toBe(200);
    await sunucu.motor.kur("deneme");
    expect(erisim).toHaveBeenCalledWith("/usr/sbin/taskpolicy", fs.constants.X_OK);
    expect(uyari).toHaveBeenCalledWith(expect.stringContaining("/usr/sbin/taskpolicy"));
    expect(fs.readFileSync(iz, "utf8")).toBe("kur deneme\nkur deneme\n");
  });
});
