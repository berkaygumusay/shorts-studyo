import { describe, expect, it } from "vitest";
import { guvenliBaglanti, kucukResim } from "../src/guvenli";

describe("guvenli", () => {
  it("https_baglanti_gecer", () => {
    expect(guvenliBaglanti("https://www.youtube.com/watch?v=KdiQCp0mqqk")).toBe("https://www.youtube.com/watch?v=KdiQCp0mqqk");
  });
  it.each(["javascript:alert(1)", "data:text/html,x", "http://x", "//x", "bozuk", "", "ftp://x"])("reddeder: %s", (u) => {
    expect(guvenliBaglanti(u)).toBeNull();
  });
  it("kucuk_resim", () => {
    expect(kucukResim("KdiQCp0mqqk")).toBe("https://i.ytimg.com/vi/KdiQCp0mqqk/mqdefault.jpg");
    expect(kucukResim("../x")).toBeNull();
    expect(kucukResim("kötü")).toBeNull();
    expect(kucukResim("KdiQCp0mqqk/../x")).toBeNull();
  });
});
