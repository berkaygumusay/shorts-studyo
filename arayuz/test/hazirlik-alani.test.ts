import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hazirlikAc, hazirlikKapat, hazirlikKoku, hazirligiTasi, klonla, onKosuUygun } from "../src/hazirlik-alani.js";
import { kokleriCoz, type Kokler } from "../src/yollar.js";

const cpHatasi = vi.hoisted(() => ({ acik: false }));
vi.mock("node:child_process", async (orijinal) => {
  const gercek = await orijinal<typeof import("node:child_process")>();
  return { ...gercek, spawnSync: (...arg: Parameters<typeof gercek.spawnSync>) => {
    if (cpHatasi.acik && arg[0] === "/bin/cp" && Array.isArray(arg[1])) {
      fs.writeFileSync(arg[1].at(-1)!, "kısmi klon");
      return { status: 1 };
    }
    return gercek.spawnSync(...arg);
  } };
});

describe.skipIf(process.platform !== "darwin")("APFS hazırlık alanı", () => {
  let tmp: string;
  let kok: string;
  let k: Kokler;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "on-kosu-"));
    kok = path.join(tmp, "hazirlik");
    vi.stubEnv("SHORTS_HAZIRLIK", kok);
    k = kokleriCoz({ MOTOR_DEPO: path.join(tmp, "depo") });
    for (const dizin of [path.join(k.isler, "is"), k.kuyruk, k.inceleme, k.kesif]) {
      fs.mkdirSync(dizin, { recursive: true });
      fs.writeFileSync(path.join(dizin, "veri"), "ozgun");
    }
    fs.writeFileSync(k.islenen, "ozgun");
  });

  afterEach(() => {
    cpHatasi.acik = false;
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("aynı birimde kökü oluşturur ve 2 GB yeterlidir", () => {
    expect(hazirlikKoku()).toBe(kok);
    expect(onKosuUygun(k, () => 2)).toBe(true);
    expect(fs.statSync(kok).dev).toBe(fs.statSync(k.isler).dev);
  });

  it("farklı dev değerinde ve disk 2 GB altındayken reddeder", () => {
    expect(onKosuUygun(k, () => 1.99)).toBe(false);
    const stat = fs.statSync;
    vi.spyOn(fs, "statSync").mockImplementation((...arg: Parameters<typeof stat>) => {
      const sonuc = stat(...arg);
      if (arg[0] === k.isler && sonuc !== undefined && typeof sonuc.dev === "number") sonuc.dev += 1;
      return sonuc;
    });
    expect(onKosuUygun(k, () => 5)).toBe(false);
  });

  it("cp başarısız olduğunda kısmi hedefi siler", () => {
    const hedef = path.join(tmp, "hedef");
    cpHatasi.acik = true;
    expect(klonla(k.islenen, hedef)).toBe(false);
    expect(fs.existsSync(hedef)).toBe(false);
  });

  it("taşıma anında hazırlık başka birimde görünürse iş dizinine dokunmaz", () => {
    const alan = hazirlikAc(k, "is")!;
    fs.writeFileSync(path.join(alan.k.isler, "is", "veri"), "taşınacak");
    const stat = fs.statSync;
    vi.spyOn(fs, "statSync").mockImplementation((...arg: Parameters<typeof stat>) => {
      const sonuc = stat(...arg);
      if (arg[0] === alan.yol && sonuc !== undefined && typeof sonuc.dev === "number") sonuc.dev += 1;
      return sonuc;
    });
    const rename = vi.spyOn(fs, "renameSync");
    expect(hazirligiTasi(k, "is", alan)).toBe(false);
    expect(rename).not.toHaveBeenCalled();
    expect(fs.readdirSync(k.isler)).toEqual(["is"]);
    expect(fs.readFileSync(path.join(k.isler, "is", "veri"), "utf8")).toBe("ozgun");
  });

  it("beş kökü ayırır, yan kökteki değişikliği yakalar ve yalnız klonu siler", () => {
    fs.symlinkSync("veri", path.join(k.isler, "is", "goreli"));
    const alan = hazirlikAc(k, "is")!;
    expect(alan.k.depo).toBe(k.depo);
    for (const ad of ["isler", "kuyruk", "inceleme", "kesif", "islenen"] as const) {
      const alt = ad === "isler" ? "is/veri" : ad === "islenen" ? "" : "veri";
      expect(fs.readFileSync(path.join(alan.k[ad], alt), "utf8")).toBe("ozgun");
      expect(alan.k[ad]).not.toBe(k[ad]);
    }
    fs.writeFileSync(path.join(alan.k.isler, "is", "veri"), "yeni");
    expect(fs.readFileSync(path.join(alan.k.isler, "is", "goreli"), "utf8")).toBe("yeni");
    expect(alan.koklerDegismedi()).toBe(true);
    fs.appendFileSync(path.join(alan.k.kuyruk, "veri"), "!");
    expect(alan.koklerDegismedi()).toBe(false);
    hazirlikKapat(alan.yol);
    expect(fs.existsSync(alan.yol)).toBe(false);
    expect(fs.readFileSync(path.join(k.isler, "is/veri"), "utf8")).toBe("ozgun");
  });

  it("korunan kökün altına ve korunan köke açılan bağa hazırlık alanı kurmaz", () => {
    expect(onKosuUygun(k, () => 5, path.join(k.isler, "hazirlik"))).toBe(false);
    expect(fs.existsSync(path.join(k.isler, "hazirlik"))).toBe(false);
    fs.symlinkSync(k.kuyruk, path.join(k.isler, "is", "bag"));
    expect(hazirlikAc(k, "is")).toBeNull();
    expect(fs.readdirSync(kok)).toEqual([]);
  });
});
