import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KONTROL_AZAMI, kontrolAyristir, kontrolDosyasiOku } from "../src/kontrol-raporu.js";

/** bin/kontrol.py'nin yazdığı biçim (md satırları ve sabit liste birebir). */
const rapor = (maddeler: [string, string, string][], video = "rdr2-ornek-konu.mp4"): string =>
  [
    `# KONTROL — ${video}`,
    "",
    "Makine ölçümü (`bin/kontrol.py`). Ses dinlenmedi; yalnız ölçüldü.",
    "",
    "| Madde | Sonuç | Ayrıntı |",
    "|---|---|---|",
    ...maddeler.map(([m, d, ay]) => `| ${m} | ${d} | ${ay} |`),
    "",
    "## SENTEZ §6 yayın öncesi listesi",
    "",
    "| # | Soru | Cevap |",
    "|---|---|---|",
    "| 1 | 0,2 sn karesi (ses ve yazı kapalı) sıradan olmayan bir şey gösteriyor mu? | İNSAN/AJAN: `kontrol/kare-0.2.png` |",
    "| 5 | 4,0 sn'den uzun durağan plan yok mu? | HAYIR (tablo) |",
    "| + | Çıplaklık / sürprizbozan / ara sahne yok mu? | AJAN: `kontrol/kareler.jpg` gözle; kara liste satırı | kesik? |",
    "",
  ].join("\n");

const M: [string, string, string][] = [
  ["Biçim 1080x1920 30 fps", "EVET", "1080x1920 30/1, 31.47 sn"],
  ["Süre 25-45 sn (danışman önerisi; düşürmez)", "UYARI", "47.0 sn"],
  ["Seste 0,4 sn'den uzun sessizlik yok (müzik hiç susmaz)", "—", "sessizlik başlangıçları: yok"],
  ["İzin durumu (bilgi; düşürmez)", "BİLGİ", "A: izin | yok; B: istenmedi"],
  ["Kural 7: altyazı", "?", "ölçülemedi: a | b | c"],
];

describe("kontrolAyristir", () => {
  it("gerçek biçim: maddeler, liste, video; gecti true (liste HAYIR'ı saymaz)", () => {
    const r = kontrolAyristir(rapor(M));
    expect(r.var).toBe(true);
    expect(r.video).toBe("rdr2-ornek-konu.mp4");
    expect(r.gecti).toBe(true);
    expect(r.maddeler).toHaveLength(5);
    expect(r.maddeler[0]).toEqual({ madde: "Biçim 1080x1920 30 fps", sonuc: "EVET", ayrinti: "1080x1920 30/1, 31.47 sn" });
    expect(r.uyari).toEqual(["Süre 25-45 sn (danışman önerisi; düşürmez)"]);
    expect(r.dusen).toEqual([]);
    expect(r.liste.map((e) => e.no)).toEqual(["1", "5", "+"]);
    expect(r.liste[0]).toEqual({ no: "1", soru: "0,2 sn karesi (ses ve yazı kapalı) sıradan olmayan bir şey gösteriyor mu?", cevap: "İNSAN/AJAN: `kontrol/kare-0.2.png`" });
    expect(r.liste[2]!.cevap).toBe("AJAN: `kontrol/kareler.jpg` gözle; kara liste satırı | kesik?");
  });

  it("kaçışsız | ayrıntıda korunur; sonuç sütunu bilinen kümeye göre bulunur", () => {
    const r = kontrolAyristir(rapor(M));
    expect(r.maddeler[3]).toEqual({ madde: "İzin durumu (bilgi; düşürmez)", sonuc: "BİLGİ", ayrinti: "A: izin | yok; B: istenmedi" });
    expect(r.maddeler[4]!.ayrinti).toBe("ölçülemedi: a | b | c");
  });

  it("madde adında | olsa da sonuç hücresi bilinen kümeden bulunur; bilinmeyen sonuç tam 3 hücrede kabul", () => {
    const r = kontrolAyristir(rapor([["a | b", "HAYIR", "x"], ["yeni", "BEKLE", "y"]]));
    expect(r.maddeler[0]).toEqual({ madde: "a | b", sonuc: "HAYIR", ayrinti: "x" });
    expect(r.maddeler[1]).toEqual({ madde: "yeni", sonuc: "BEKLE", ayrinti: "y" });
  });

  it("HAYIR varsa gecti false, dusen madde adları; boş ayrıntı korunur", () => {
    const r = kontrolAyristir(rapor([["Kural 5", "HAYIR", "en uzun 4.2 sn"], ["Başka", "EVET", ""], ["Ötekisi", "HAYIR", "z"]]));
    expect(r.gecti).toBe(false);
    expect(r.dusen).toEqual(["Kural 5", "Ötekisi"]);
    expect(r.maddeler[1]!.ayrinti).toBe("");
  });

  it("CRLF kabul; liste tablosu yoksa liste boş ama var:true; başlık yoksa video null", () => {
    const a = kontrolAyristir(rapor(M).replace(/\n/g, "\r\n"));
    expect(a.var).toBe(true);
    expect(a.maddeler[0]!.ayrinti).toBe("1080x1920 30/1, 31.47 sn");
    const b = kontrolAyristir("| Madde | Sonuç | Ayrıntı |\n|---|---|---|\n| m | EVET | a |\n");
    expect(b).toMatchObject({ var: true, video: null, liste: [] });
  });

  it("çözülemeyen biçim var:false (uydurma yok)", () => {
    const bos = { var: false, video: null, gecti: null, maddeler: [], liste: [], dusen: [], uyari: [] };
    expect(kontrolAyristir("")).toEqual(bos);
    expect(kontrolAyristir("# Kontrol\ngeçti\n")).toEqual(bos);
    expect(kontrolAyristir("| Madde | Sonuç | Ayrıntı |\n|---|---|---|\n")).toEqual(bos); // satırsız
    expect(kontrolAyristir("| Madde | Sonuç | Ayrıntı |\n|---|---|---|\n| yalniz bir hucre |\n")).toEqual(bos);
    expect(kontrolAyristir("| Madde | Sonuç | Ayrıntı |\n|---|---|---|\n| a | b | c | d |\n")).toEqual(bos); // bilinmeyen sonuçta fazla hücre belirsiz
    expect(kontrolAyristir("| Madde | Sonuç | Ayrıntı |\nayraç yok\n| m | EVET | a |\n")).toEqual(bos);
  });
});

describe("kontrolDosyasiOku", () => {
  let t: string;
  beforeEach(() => {
    t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kontrol-")));
  });
  afterEach(() => fs.rmSync(t, { recursive: true, force: true }));

  it("düz dosya okunur; yok, dizin, bağ ve aşırı büyük dosya var:false", () => {
    fs.writeFileSync(path.join(t, "KONTROL.md"), rapor(M));
    expect(kontrolDosyasiOku(path.join(t, "KONTROL.md")).var).toBe(true);
    expect(kontrolDosyasiOku(path.join(t, "yok.md")).var).toBe(false);
    expect(kontrolDosyasiOku(t).var).toBe(false);
    fs.symlinkSync(path.join(t, "KONTROL.md"), path.join(t, "bag.md"));
    expect(kontrolDosyasiOku(path.join(t, "bag.md")).var).toBe(false);
    fs.writeFileSync(path.join(t, "dev.md"), rapor(M) + "x".repeat(KONTROL_AZAMI));
    expect(kontrolDosyasiOku(path.join(t, "dev.md")).var).toBe(false);
  });
});

describe("kontrolAyristir: düşman girdi", () => {
  const BASLIK = "| Madde | Sonuç | Ayrıntı |\n|---|---|---|\n";
  it("256 KB'lık geri izleme tuzağı girdileri 100 ms'den kısa sürede çözülür", () => {
    const girdiler = [
      BASLIK + ("| " + "a |".repeat(2000)).repeat(1) + "\n",
      BASLIK + "|" + " ".repeat(200_000) + "x\n",
      BASLIK + Array.from({ length: 25_000 }, () => "| a | b |").join("\n") + "\n",
      BASLIK + "| m |" + " EVET |".repeat(30_000) + " x\n",
      BASLIK + "|" + "|".repeat(250_000) + "\n",
    ];
    for (const g of girdiler) {
      expect(g.length).toBeLessThanOrEqual(256 * 1024 + 64);
      // Yüklü makinede tek ölçüm gürültülüdür: üç denemenin en iyisi (geri izleme patlaması her denemede saniyeler sürerdi).
      let en = Infinity;
      for (let i = 0; i < 3; i++) {
        const t0 = performance.now();
        expect(kontrolAyristir(g).var).toBe(false);
        en = Math.min(en, performance.now() - t0);
      }
      expect(en).toBeLessThan(100);
    }
  });

  it("8 KB'tan uzun satır içeren rapor var:false", () => {
    expect(kontrolAyristir(BASLIK + "| m | EVET | " + "x".repeat(9000) + " |\n").var).toBe(false);
    expect(kontrolAyristir(BASLIK + "| m | EVET | " + "x".repeat(500) + " |\n").var).toBe(true);
  });

  it("madde adında ya da ayrıntıda kaçışsız | olsa da bilinen sonuç hücresinden ayrılır", () => {
    const r = kontrolAyristir(BASLIK + "| a | b | HAYIR | c | d |\n");
    expect(r.maddeler).toEqual([{ madde: "a | b", sonuc: "HAYIR", ayrinti: "c | d" }]);
  });
});

