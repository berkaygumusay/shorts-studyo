import { Duplex } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SirAraci, sirAraciniAc } from "../src/sir-araci.js";

function sahteAraci() {
  const istekler: Record<string, unknown>[] = [];
  const akis = new Duplex({
    read() {},
    write(baytlar, _kodlama, tamamla) {
      istekler.push(JSON.parse(baytlar.toString("utf8")));
      tamamla();
    },
  });
  const araci = new SirAraci(akis);
  const yanit = (sira: number, alanlar: object) => akis.emit("data", Buffer.from(JSON.stringify({ v: 1, kimlik: istekler[sira]?.kimlik, ...alanlar }) + "\n"));
  return { araci, akis, istekler, yanit };
}

afterEach(() => vi.useRealTimers());

describe("sır aracısı v1", () => {
  it("FIFO çerçeveleri ve düz UTF-8'i taşır; yok, okuma ve silmede normaldir", async () => {
    const { araci, akis, istekler, yanit } = sahteAraci();
    const deger = "bir\nikİ 🐚";
    const okuma = araci.oku("claude");
    const yazma = araci.yaz("youtube:kanal:UC_1", deger);
    const silme = araci.sil("youtube:istemci");
    const olmayan = araci.oku("cartesia");
    expect(istekler).toEqual([{ v: 1, kimlik: expect.stringMatching(/^[A-Za-z0-9_-]+$/), islem: "oku", sir: "claude" }]);
    const baytlar = Buffer.from(JSON.stringify({ v: 1, kimlik: istekler[0]?.kimlik, tamam: true, deger }) + "\n");
    akis.emit("data", baytlar.subarray(0, baytlar.length - 4));
    akis.emit("data", baytlar.subarray(baytlar.length - 4));
    expect(await okuma).toBe(deger);
    expect(istekler[1]).toMatchObject({ islem: "yaz", sir: "youtube:kanal:UC_1", deger });
    yanit(1, { tamam: true });
    yanit(2, { tamam: false, hata: "yok" });
    yanit(3, { tamam: false, hata: "yok" });
    await expect(yazma).resolves.toBeUndefined();
    await expect(silme).resolves.toBeUndefined();
    await expect(olmayan).resolves.toBeNull();
  });

  it("kapalı liste, UTF-8 değer ve JSON satır sınırını göndermeden uygular", async () => {
    const { araci, istekler, yanit } = sahteAraci();
    await expect(araci.oku("youtube:kanal:" + "a".repeat(65))).rejects.toMatchObject({ kod: "izinsiz" });
    await expect(araci.oku("youtube:kanal:kanal\n")).rejects.toMatchObject({ kod: "izinsiz" });
    await expect(araci.yaz("claude", "GIZLI-DEGER-123")).rejects.toMatchObject({ kod: "izinsiz", message: "izinsiz" });
    await expect(araci.sil("cartesia")).rejects.toMatchObject({ kod: "izinsiz" });
    await expect(araci.yaz("youtube:istemci", "ü".repeat(8193))).rejects.toMatchObject({ kod: "gecersiz" });
    await expect(araci.yaz("youtube:istemci", "\0".repeat(16384))).rejects.toMatchObject({ kod: "gecersiz" });
    expect(istekler).toEqual([]);
    const yazma = araci.yaz("youtube:istemci", "ü".repeat(8192));
    yanit(0, { tamam: true });
    await yazma;
  });

  it("60 saniyede yalnız o isteği düşürür ve geciken yanıtı sessizce atar", async () => {
    vi.useFakeTimers();
    const { araci, istekler, yanit } = sahteAraci();
    const onceki = expect(araci.oku("claude")).rejects.toMatchObject({ kod: "araci_zaman_asimi" });
    const sonraki = araci.oku("cartesia");
    vi.advanceTimersByTime(59_999);
    expect(istekler).toHaveLength(1);
    vi.advanceTimersByTime(1);
    await onceki;
    expect(istekler).toHaveLength(2);
    yanit(0, { tamam: true, deger: "GIZLI-DEGER-123" });
    yanit(1, { tamam: true, deger: "sonraki" });
    await expect(sonraki).resolves.toBe("sonraki");
  });

  it("kimlik:null protokol hatasını değer, kanal kimliği ve fd ayrıntısı olmadan bildirir", async () => {
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const { araci, yanit } = sahteAraci();
      const okuma = araci.oku("youtube:kanal:kanal_42");
      yanit(0, { kimlik: null, tamam: false, hata: "gecersiz" });
      await expect(okuma).rejects.toMatchObject({ kod: "gecersiz", message: "gecersiz" });
      expect(uyari.mock.calls).toEqual([["sır aracısı: geçersiz çerçeve (gecersiz)"]]);
      const diger = araci.oku("cartesia");
      yanit(1, { tamam: false, hata: "erisim_reddedildi" });
      await expect(diger).rejects.toMatchObject({ kod: "erisim_reddedildi" });
    } finally {
      uyari.mockRestore();
    }
  });

  it.each(["kopma", "uzun satır", "uzun değer", "bozuk UTF-8", "bozuk JSON", "bilinmeyen alan", "soket hatası"])("%s: bekleyen ve sonraki istekler kalıcı araci_yok olur", async (tur) => {
    const { araci, akis, yanit } = sahteAraci();
    const bekleyen = [araci.oku("claude"), araci.oku("cartesia")];
    if (tur === "kopma") akis.emit("end");
    else if (tur === "uzun satır") akis.emit("data", Buffer.alloc(65537, 32));
    else if (tur === "uzun değer") yanit(0, { tamam: true, deger: "ü".repeat(8193) });
    else if (tur === "bozuk UTF-8") akis.emit("data", Buffer.from([0xff, 0x0a]));
    else if (tur === "bozuk JSON") akis.emit("data", Buffer.from('{"GIZLI-DEGER-123":\n'));
    else if (tur === "soket hatası") akis.emit("error", new Error("GIZLI-DEGER-123"));
    else yanit(0, { tamam: false, hata: "yok", deger: "GIZLI-DEGER-123" });
    for (const istek of [...bekleyen, araci.oku("youtube:istemci")]) {
      await expect(istek).rejects.toMatchObject({ kod: "araci_yok", message: "araci_yok" });
    }
  });

  it("bildirim geçersizse veya test kipindeyse bağlanmaz", () => {
    expect(sirAraciniAc({})).toBeUndefined();
    expect(sirAraciniAc({ STUDYO_SIR_FD: "04" })).toBeUndefined();
    expect(sirAraciniAc({ STUDYO_SIR_FD: "4", ARAYUZ_TEST: "1" })).toBeUndefined();
  });
});
