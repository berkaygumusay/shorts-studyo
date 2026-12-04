import { expect, it } from "vitest";
import { PaBolumGirdisi } from "../src/animasyon/bolumler.js";
import { PaDogrulama, PaOlgular, PaYayin } from "../src/animasyon/pa-semalar.js";

const olgu = (sources: string[]) => [{ id: "f1", claim: "İddia.", kind: "history", sources, note: "" }];

it("kaynakta IP adresi ve tek etiketli ad kabul edilmez, alan adları kabul edilir", () => {
  for (const url of ["http://1.2.3.4/a", "http://[::1]/a", "http://localhost/a", "https://kayit.example.com./a"]) {
    expect(PaOlgular.safeParse(olgu([url])).success, url).toBe(url.endsWith("./a"));
  }
  expect(PaOlgular.safeParse(olgu(["https://müzik.example.com/a", "https://örnek.рф/b"])).success).toBe(true);
});

it("öneri ve metin satır sonu, denetim, bidi ve sıfır genişlik karakteri taşıyamaz", () => {
  const oneri = (metin: string) => PaDogrulama.safeParse({ olgular: [], cumleler: [{ id: "s1a", durum: "oneri", oneri: metin }] }).success;
  expect(oneri("Temiz bir öneri.")).toBe(true);
  for (const kotu of ["İki\nsatır.", "Ters \u202Eyön.", "Sıfır\u200Bgenişlik.", "Ayırıcı\u2028satır.", " Boşluklu.", "Sekme\t."]) {
    expect(oneri(kotu), JSON.stringify(kotu)).toBe(false);
  }
});

it("şarkı adı ve sanatçı denetim, bidi ve sıfır genişlik karakteri taşıyamaz", () => {
  const girdi = (sarki_adi: string) => PaBolumGirdisi.safeParse({ sarki_adi, sanatci: "Led Zeppelin", yil: 1971 }).success;
  expect(girdi("Stairway to Heaven")).toBe(true);
  for (const kotu of ["Ters \u202Eyön", "Sıfır\u200Bgenişlik", "İki\nsatır"]) expect(girdi(kotu), JSON.stringify(kotu)).toBe(false);
});

it("yayın çıktısı yalnız olgu kimlikleri, sıkı hashtagler ve görünür alt metin taşır", () => {
  const yayin = { biliyor: ["f1"], hashtagler: ["#plakarkasi", "#müzik", "#rock1971"], alt_metin: "Bir plak dönüyor." };
  expect(PaYayin.safeParse(yayin).success).toBe(true);
  for (const degisim of [
    { biliyor: ["f1", "f1"] }, { kanca: "Ajan kancası." }, { alt_metin: "Bir plak\u202E dönüyor." },
    { hashtagler: ["#plakarkasi", "#rock-n-roll", "#müzik"] },
    { hashtagler: ["#plakarkasi", "#müzik", "#müzik\n"] },
  ]) {
    expect(PaYayin.safeParse({ ...yayin, ...degisim }).success).toBe(false);
  }
});
