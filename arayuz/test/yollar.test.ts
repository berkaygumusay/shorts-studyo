import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { adGecerli, isYolu, kokleriCoz, motorOrtami } from "../src/yollar.js";
import { GecersizGirdi } from "../src/hatalar.js";

const GERCEK_DEPO = path.resolve(import.meta.dirname, "..", "..");

function gecici(): string {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "yollar-")));
}

describe("kokleriCoz", () => {
  it("varsayılan kökler EEL kanal dizini altındadır", () => {
    const k = kokleriCoz({});
    const kanal = path.join(GERCEK_DEPO, "kanallar", "easter-egg-lab");
    expect(k.depo).toBe(GERCEK_DEPO);
    expect(k).toMatchObject({ isler: path.join(kanal, "isler"), kuyruk: path.join(kanal, "kuyruk"),
      inceleme: path.join(kanal, "inceleme"), kesif: path.join(kanal, "kesif"), islenen: path.join(kanal, "islenen.jsonl"),
      izin: path.join(kanal, "izin"), marka: path.join(kanal, "marka") });
  });

  it("her MOTOR_* değişkeni geçersiz kılar", () => {
    const t = gecici();
    const k = kokleriCoz({
      MOTOR_DEPO: path.join(t, "d"),
      MOTOR_ISLER: path.join(t, "i"),
      MOTOR_KUYRUK: path.join(t, "k"),
      MOTOR_INCELEME: path.join(t, "n"),
      MOTOR_KESIF: path.join(t, "e"),
      MOTOR_ISLENEN: path.join(t, "s.jsonl"),
      MOTOR_IZIN: path.join(t, "izinler"),
      MOTOR_MARKA: path.join(t, "varliklar"),
    });
    expect(k).toEqual({
      depo: path.join(t, "d"),
      isler: path.join(t, "i"),
      kuyruk: path.join(t, "k"),
      inceleme: path.join(t, "n"),
      kesif: path.join(t, "e"),
      islenen: path.join(t, "s.jsonl"),
      izin: path.join(t, "izinler"),
      marka: path.join(t, "varliklar"),
    });
  });

  it("boş değer ayarsız sayılır", () => {
    const k = kokleriCoz({ MOTOR_DEPO: "", MOTOR_ISLER: "" });
    expect(k.depo).toBe(GERCEK_DEPO);
    expect(k.isler).toBe(path.join(GERCEK_DEPO, "kanallar", "easter-egg-lab", "isler"));
  });

  it("test kipinde gerçek depo içindeki kök hata verir", () => {
    const t = gecici();
    const env = {
      ARAYUZ_TEST: "1",
      MOTOR_DEPO: t,
      MOTOR_ISLER: path.join(t, "i"),
      MOTOR_KUYRUK: path.join(t, "k"),
      MOTOR_INCELEME: path.join(t, "n"),
      MOTOR_KESIF: path.join(t, "e"),
      MOTOR_ISLENEN: path.join(t, "s.jsonl"),
    };
    expect(() => kokleriCoz(env)).not.toThrow();
    expect(() => kokleriCoz({ ...env, MOTOR_KESIF: path.join(GERCEK_DEPO, "kesif") })).toThrow(
      "test kipinde kök depo içinde: kesif",
    );
    expect(() => kokleriCoz({ ...env, MOTOR_ISLENEN: path.join(GERCEK_DEPO, "islenen.jsonl") })).toThrow(
      "test kipinde kök depo içinde: islenen",
    );
  });

  it("test kipinde ayarsız kökler (varsayılan) hata verir", () => {
    expect(() => kokleriCoz({ ARAYUZ_TEST: "1" })).toThrow("test kipinde kök depo içinde");
  });

  it("test kipinde MOTOR_DEPO geçici kopya ise türetilen kökler geçer", () => {
    const t = gecici();
    expect(() => kokleriCoz({ ARAYUZ_TEST: "1", MOTOR_DEPO: t })).not.toThrow();
  });

  it("sembolik bağ üzerinden depoya işaret eden kök yakalanır", () => {
    const t = gecici();
    const bag = path.join(t, "bag");
    fs.symlinkSync(GERCEK_DEPO, bag);
    expect(() =>
      kokleriCoz({ ARAYUZ_TEST: "1", MOTOR_DEPO: t, MOTOR_ISLER: path.join(bag, "isler") }),
    ).toThrow("test kipinde kök depo içinde: isler");
  });

  it("test kipi kapalıyken gerçek depo kabul edilir", () => {
    expect(() => kokleriCoz({})).not.toThrow();
  });
});

describe("kök koruması ek durumlar", () => {
  const ADLAR = ["isler", "kuyruk", "inceleme", "kesif", "islenen", "izin", "marka"] as const;
  const MOTOR: Record<(typeof ADLAR)[number], string> = {
    isler: "MOTOR_ISLER",
    kuyruk: "MOTOR_KUYRUK",
    inceleme: "MOTOR_INCELEME",
    kesif: "MOTOR_KESIF",
    islenen: "MOTOR_ISLENEN",
    izin: "MOTOR_IZIN",
    marka: "MOTOR_MARKA",
  };
  const temel = (t: string) => ({ ARAYUZ_TEST: "1", MOTOR_DEPO: t });

  it("köklerin her biri depo içinde ise hata verir", () => {
    const t = gecici();
    for (const ad of ADLAR) {
      expect(() => kokleriCoz({ ...temel(t), [MOTOR[ad]]: path.join(GERCEK_DEPO, "x") })).toThrow(
        `test kipinde kök depo içinde: ${ad}`,
      );
    }
  });

  it("depo köküne eşit kök hata verir", () => {
    const t = gecici();
    expect(() => kokleriCoz({ ...temel(t), MOTOR_ISLER: GERCEK_DEPO })).toThrow("isler");
  });

  it("'..' ile başlayan depo içi ad hata verir", () => {
    const t = gecici();
    expect(() => kokleriCoz({ ...temel(t), MOTOR_ISLER: path.join(GERCEK_DEPO, "..isler") })).toThrow("isler");
  });

  it("x/../isler biçimi hata verir", () => {
    const t = gecici();
    expect(() =>
      kokleriCoz({ ...temel(t), MOTOR_ISLER: path.join(GERCEK_DEPO, "x", "..", "isler") }),
    ).toThrow("isler");
  });

  it("önek kardeşi (<depo>-kopya) içeride sayılmaz", () => {
    const t = gecici();
    expect(() => kokleriCoz({ ...temel(t), MOTOR_ISLER: GERCEK_DEPO + "-kopya/isler" })).not.toThrow();
  });

  it("MOTOR_DEPO kopyası, diğer kökler hem kopyanın hem gerçek deponun dışında ise geçer", () => {
    const t = gecici();
    const d = gecici();
    const env = { ...temel(t) } as Record<string, string>;
    for (const ad of ADLAR) env[MOTOR[ad]] = path.join(d, ad);
    expect(() => kokleriCoz(env)).not.toThrow();
  });

  it("büyük-küçük harfi değiştirilmiş yol yakalanır (dosya sistemi duyarsızsa)", (ctx) => {
    const ters = GERCEK_DEPO.replace(/[a-z]/gi, (c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()));
    if (!fs.existsSync(ters)) ctx.skip();
    const t = gecici();
    expect(() => kokleriCoz({ ...temel(t), MOTOR_ISLER: path.join(ters, "isler") })).toThrow("isler");
  });
});

describe("adGecerli / isYolu", () => {
  it("geçerli adlar", () => {
    expect(adGecerli("rdr2-vampir")).toBe(true);
    expect(adGecerli("a")).toBe(true);
    expect(adGecerli("a".repeat(64))).toBe(true);
  });
  it("geçersiz adlar", () => {
    for (const ad of ["../x", "A", "", "a".repeat(65), "a b", "a/b", "-a"]) {
      expect(adGecerli(ad)).toBe(false);
    }
  });
  it("isYolu geçerli adda yol, geçersizde GecersizGirdi", () => {
    const k = kokleriCoz({});
    expect(isYolu(k, "bigfoot")).toBe(path.join(k.isler, "bigfoot"));
    expect(() => isYolu(k, "../x")).toThrow(GecersizGirdi);
    expect(() => isYolu(k, "A")).toThrow(expect.objectContaining({ durum: 400 }));
  });
});

describe("motorOrtami", () => {
  it("sırları taşımaz, sabitleri koyar", () => {
    const t = gecici();
    const k = kokleriCoz({ MOTOR_DEPO: t });
    const o = motorOrtami(k, {
      CARTESIA_API_KEY: "gizli",
      ANTHROPIC_API_KEY: "gizli",
      CLAUDE_CODE_X: "1",
      HOME: "/h",
      LANG: "tr_TR.UTF-8",
      UV_OFFLINE: "1",
    });
    expect(o.CARTESIA_API_KEY).toBeUndefined();
    expect(o.ANTHROPIC_API_KEY).toBeUndefined();
    expect(o.CLAUDE_CODE_X).toBeUndefined();
    expect(o.PYTHONDONTWRITEBYTECODE).toBe("1");
    expect(o.HOME).toBe("/h");
    expect(o.LANG).toBe("tr_TR.UTF-8");
    expect(o.UV_OFFLINE).toBe("1");
    expect(o.USER).toBeUndefined();
    expect(o.PATH).toContain("/opt/homebrew/bin");
    expect(o.PATH).toContain("/usr/bin");
    expect(o.PATH).toContain(path.join(os.homedir(), ".local/bin"));
    expect(o.PATH).not.toContain(".venv/bin");
    expect(o.MOTOR_DEPO).toBeUndefined();
    expect(o.MOTOR_ISLER).toBe(k.isler);
    expect(o.MOTOR_KUYRUK).toBe(k.kuyruk);
    expect(o.MOTOR_INCELEME).toBe(k.inceleme);
    expect(o.MOTOR_KESIF).toBe(k.kesif);
    expect(o.MOTOR_ISLENEN).toBe(k.islenen);
    expect(o.MOTOR_IZIN).toBe(k.izin);
    expect(o.MOTOR_MARKA).toBe(k.marka);
  });

  it("transkript ayarları (GTA6_TRANSKRIPT, GTA6_WHISPER_MODEL, GTA6_WHISPER_CPU) varsa geçer, yoksa eklenmez", () => {
    const k = kokleriCoz({ MOTOR_DEPO: gecici() });
    const o = motorOrtami(k, { GTA6_TRANSKRIPT: "yok", GTA6_WHISPER_MODEL: "small", GTA6_WHISPER_CPU: "4", GTA6_BASKA: "x" });
    expect(o).toMatchObject({ GTA6_TRANSKRIPT: "yok", GTA6_WHISPER_MODEL: "small", GTA6_WHISPER_CPU: "4" });
    expect(o.GTA6_BASKA).toBeUndefined();
    const bos = motorOrtami(k, {});
    for (const ad of ["GTA6_TRANSKRIPT", "GTA6_WHISPER_MODEL", "GTA6_WHISPER_CPU"]) expect(Object.hasOwn(bos, ad)).toBe(false);
  });

  it(".venv/bin varsa PATH'in başındadır", () => {
    const t = gecici();
    fs.mkdirSync(path.join(t, ".venv", "bin"), { recursive: true });
    const k = kokleriCoz({ MOTOR_DEPO: t });
    const o = motorOrtami(k, {});
    expect(o.PATH?.split(":")[0]).toBe(path.join(t, ".venv", "bin"));
  });

  it("göreli Kokler verilse bile MOTOR_* mutlak yayılır", () => {
    const o = motorOrtami(
      { depo: "d", isler: "i", kuyruk: "k", inceleme: "n", kesif: "e", islenen: "s.jsonl", izin: "z", marka: "m" },
      {},
    );
    for (const ad of ["MOTOR_ISLER", "MOTOR_KUYRUK", "MOTOR_INCELEME", "MOTOR_KESIF", "MOTOR_ISLENEN", "MOTOR_IZIN", "MOTOR_MARKA"]) {
      expect(path.isAbsolute(o[ad] ?? "")).toBe(true);
    }
  });
});
