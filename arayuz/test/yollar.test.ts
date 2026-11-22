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
  it("varsayılan kökler depo altındadır", () => {
    const k = kokleriCoz({});
    expect(k.depo).toBe(GERCEK_DEPO);
    expect(k.isler).toBe(path.join(GERCEK_DEPO, "isler"));
    expect(k.kuyruk).toBe(path.join(GERCEK_DEPO, "kuyruk"));
    expect(k.inceleme).toBe(path.join(GERCEK_DEPO, "inceleme"));
    expect(k.kesif).toBe(path.join(GERCEK_DEPO, "kesif"));
    expect(k.islenen).toBe(path.join(GERCEK_DEPO, "islenen.jsonl"));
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
    });
    expect(k).toEqual({
      depo: path.join(t, "d"),
      isler: path.join(t, "i"),
      kuyruk: path.join(t, "k"),
      inceleme: path.join(t, "n"),
      kesif: path.join(t, "e"),
      islenen: path.join(t, "s.jsonl"),
    });
  });

  it("boş değer ayarsız sayılır", () => {
    const k = kokleriCoz({ MOTOR_DEPO: "", MOTOR_ISLER: "" });
    expect(k.depo).toBe(GERCEK_DEPO);
    expect(k.isler).toBe(path.join(GERCEK_DEPO, "isler"));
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
    try {
      isYolu(k, "A");
    } catch (e) {
      expect((e as GecersizGirdi).durum).toBe(400);
    }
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
  });

  it(".venv/bin varsa PATH'in başındadır", () => {
    const t = gecici();
    fs.mkdirSync(path.join(t, ".venv", "bin"), { recursive: true });
    const k = kokleriCoz({ MOTOR_DEPO: t });
    const o = motorOrtami(k, {});
    expect(o.PATH?.split(":")[0]).toBe(path.join(t, ".venv", "bin"));
  });
});
