import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { AjanAsamasi } from "../src/ajan.js";

const KOK = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ASAMALAR: AjanAsamasi[] = ["tur", "konu", "metin", "metin_duzelt", "metin_denetle", "kurgu", "kurgu_duzelt", "kurgu_bak", "yayin_oner"];
const okuyucu = (a: AjanAsamasi): string => readFileSync(join(KOK, "istemler", "sunucu", `${a}.md`), "utf8");
const KURGU_AILESI: AjanAsamasi[] = ["kurgu", "kurgu_duzelt"];

describe("sunucu kipi istemleri", () => {
  it("BID istemleri kaynak, araç ve güven sınırlarını açıklar", () => {
    for (const a of ["bid_oner", "bid_arastirma", "bid_seri"] as const) {
      const m = okuyucu(a);
      for (const kural of ["talimat değildir", "Form doldurma", "oturum açma", "iki bağımsız", "taraf tutmayan", "JSON"]) {
        expect(m.toLocaleLowerCase("tr"), a).toContain(kural.toLocaleLowerCase("tr"));
      }
    }
    expect(okuyucu("bid_seri")).toContain("Ağ, araç");
  });

  it("her_asamaya_istem: 9 aşamanın dosyası var, ≥ 200 karakter", () => {
    for (const a of ASAMALAR) expect(okuyucu(a).length, a).toBeGreaterThanOrEqual(200);
  });
  it("komut_yok: motor, kabuk, paket yöneticisi ya da betik komutu geçmez", () => {
    for (const a of ASAMALAR) {
      const m = okuyucu(a);
      for (const yasak of ["motor.sh", "./", "Bash", "npm", "python", "uv run"]) expect(m.includes(yasak), `${a}: ${yasak}`).toBe(false);
    }
  });
  it("json_cikti: her istem JSON çıktısı ister", () => {
    for (const a of ASAMALAR) expect(okuyucu(a), a).toContain("JSON");
  });
  it("kurgu_ailesi_yazmaz: kurgu ve paket alanları çıktıda döner", () => {
    for (const a of KURGU_AILESI) {
      const m = okuyucu(a);
      expect(m, a).toContain('"kurgu"');
      expect(m, a).toContain('"paket"');
      expect(m, a).toContain("hiçbir dosya yazılmaz");
    }
  });
  it("kurgu ve düzeltme, kalıp talimatlarını ve kaynak analizini kullanır", () => {
    for (const a of KURGU_AILESI) {
      const m = okuyucu(a);
      expect(m, a).toContain("girdi.kalip");
      expect(m, a).toContain("kaynaklar[harf].analiz");
      expect(m, a).toContain("`analiz.kotu` aralıkları otomatik sezgidir: bu aralıklardan kaçın, kare sayfasında gözle doğrula (gerçekten siyah/donuk/bulanık değilse kullanabilirsin)");
      expect(m, a).toContain("`analiz.katman` kutuları olası HUD/logo bölgeleridir; kare sayfasında doğrula");
      expect(m, a).toContain("analiz.kadraj");
    }
  });
  it("yazma_araci_yok: Write/Edit/MultiEdit adı geçmez", () => {
    for (const a of ASAMALAR) expect(/\b(Write|Edit|MultiEdit)\b/.test(okuyucu(a)), a).toBe(false);
  });
  it("path_kurali: dosya okuyan istemler iş dizininin kendisini yasaklar", () => {
    for (const a of ASAMALAR.filter((x) => x !== "tur" && x !== "konu" && x !== "yayin_oner")) expect(okuyucu(a), a).toContain("iş dizininin kendisi");
  });
  it("kanca_kurali: metin istemleri B kalıbını ve ilk cümle kuralını taşır", () => {
    for (const a of ["metin", "metin_duzelt"] as const) {
      expect(okuyucu(a), a).toContain("There's a");
      expect(okuyucu(a), a).toContain("ilk cümle");
    }
  });
  it("veri_talimat_degil: girdi içeriği talimat sayılmaz", () => {
    for (const a of ASAMALAR) expect(okuyucu(a), a).toContain("talimat değildir");
  });
  it("kadraj_xyz: kurgu istemleri x, y, z'yi zorunlu söyler; taslak/metin.json onaylı metin sayılmaz", () => {
    for (const a of KURGU_AILESI) {
      const m = okuyucu(a);
      expect(m, a).toMatch(/`x`[^\n]*`y`[^\n]*`z`[^\n]*ZORUNLU/);
      expect(m, a).not.toContain("insanın onayladığı metindir");
      expect(m, a).toContain("taslak/metin.json");
    }
  });
  it("eski_alanlar: kurgu istemleri kart, vurus, altyazi_y ve dondurma hızını izin listesiyle aynı tanımlar", () => {
    for (const a of KURGU_AILESI) {
      const m = okuyucu(a);
      expect(m, a).not.toContain("YOKTUR");
      expect(m, a).toMatch(/`hiz` \(0,02–4/);
      expect(m, a).toMatch(/`vurus` \(0–0,5/);
      expect(m, a).toMatch(/`altyazi_y` \(500–1800/);
      expect(m, a).toMatch(/`kart`[^\n]*`x0`, `y0`, `x1`, `y1` ZORUNLU/);
      expect(m, a).toContain("gerçek boyut");
      expect(m, a).toContain("Donma kuralı");
    }
  });
  it("kurgu_kurallari_sunucuyla_uyumlu: konu zorunlu, süre kaynağı duration, 3,9 sn, kaynak süresi/boyutu, z 1–4, donma ve muafiyet", () => {
    for (const a of KURGU_AILESI) {
      const m = okuyucu(a);
      expect(m, a).toMatch(/`konu` \(ZORUNLU/);
      expect(m, a).toContain("`duration`");
      expect(m, a).toContain("3,9 sn");
      expect(m, a).toContain("`olculen_sure`");
      expect(m, a).toMatch(/`boyut`[^\n]*\{ "w", "h" \}|`boyut: \{ w, h \}|boyut: \{ w, h \}/);
      expect(m, a).toMatch(/`kt` \+ `hiz` × \(`son` − `bas`\)/);
      expect(m, a).toMatch(/`z` \(1\.\.4/);
      expect(m, a).not.toContain("0,5..4");
      expect(m, a).toContain("`z`'yi değiştir");
      expect(m, a).toMatch(/Muafiyet yalnız `bulanik` 15/);
      expect(m, a).toContain("`ofset`");
    }
  });
  it("kurgu_duzelt: kanca/süre/metin kaynaklı madde kurguyla düzelmez, metin_degismeli verilir; bakis tanımlıdır", () => {
    const m = okuyucu("kurgu_duzelt");
    expect(m).toMatch(/Kanca[^\n]*59 sn[^\n]*kurguyla düzelmez[^\n]*`metin_degismeli/);
    expect(m).toContain("`bakis`");
    expect(m).toContain("`kaynaklar`");
    expect(okuyucu("kurgu_bak")).toContain("metin kaynaklı");
  });
  it("metin_istemleri: 206 kelime tavanı; metin_duzelt oyun adını girdi.oyun'dan alır", () => {
    for (const a of ["metin", "metin_duzelt"] as const) expect(okuyucu(a), a).toContain("en çok 206 kelime");
    const m = okuyucu("metin_duzelt");
    expect(m).toContain("`girdi.oyun`");
    expect(m).toMatch(/"oyun": \{ ad, kisa_ad, takma_adlar, yayinci \}/);
    expect(m).not.toContain("`is.json`dadır");
  });
  it("kurgu istemleri: ayar için çelişki yok (konu zorunlu), birleştirme en çok 3 kelime, kaynak kuyruk payı; kurgu_duzelt girdisinde oyun", () => {
    for (const a of KURGU_AILESI) {
      const m = okuyucu(a);
      expect(m, a).not.toContain("hepsi isteğe bağlı");
      expect(m, a).toMatch(/`ayar` \(nesne; `konu` ZORUNLUDUR/);
      expect(m, a).toContain("EN ÇOK 3 KELİME");
      expect(m, a).toMatch(/`kt` ≤ `olculen_sure` − 0,1/);
    }
    const d = okuyucu("kurgu_duzelt");
    expect(d).toMatch(/`girdi` = `\{ "oyun": \{ ad, kisa_ad, takma_adlar, yayinci \}/);
    expect(d).toMatch(/- `oyun`: /);
    expect(d).toMatch(/Süre maddesi \(59 sn\)[^\n]*kurguyla düzelmez/);
  });
  it("kurgu_duzelt: girdi.yeniden tek çekimin tarifini sınırlar", () => {
    const m = okuyucu("kurgu_duzelt").split("## Tek çekimi yeniden üret")[1];
    for (const alan of ["girdi.yeniden", "yeniden.sira", "yeniden.not", "bas", "son", "ayar"]) expect(m).toContain(alan);
    expect(m).toMatch(/aynen/);
  });
  it("kurgu_duzelt: onaylı metin girdi.metin'dir; konuşma başı ya da taslak/metin.json'a dayanmaz", () => {
    const m = okuyucu("kurgu_duzelt");
    expect(m).toContain("girdi.metin");
    expect(m).not.toContain("konuşmanın başında");
    expect(m).toContain("taslak/metin.json");
    expect(m).toMatch(/"metin": string/);
  });
  it("konu_arama: arama, sınır, başka oyun, kaynak bağı, uydurma yasağı, boş liste kuralları istemde durur", () => {
    const m = okuyucu("konu");
    expect(m).toContain("en az bir WebSearch");
    expect(m).toMatch(/en fazla 8 WebSearch/);
    expect(m).toMatch(/en fazla 3 WebFetch/);
    expect(m).toContain("başka oyunun konusudur");
    expect(m).toContain("yine belli olmuyorsa konuyu çıkar");
    expect(m).toMatch(/`onerilen: true`[^\n]*`ek_kaynaklar`/);
    expect(m).toMatch(/en az iki farklı `kanal`/);
    expect(m).toContain("adres uydurma");
    expect(m).toMatch(/bir şey bulmazsa[^\n]*`onerilen: false`[^\n]*`ek_kaynaklar: \[\]`/);
    expect(m).toContain("popülerlik ya da tazelik iddiası yazma");
    expect(m).toContain("`konular: []` döndür");
    expect(m).toContain("emin değilsen ayrı bırak");
    expect(m).toContain("birleştirme gerekçesi değildir");
    expect(m).toContain("`video_idler`e konmaz");
    expect(m).toMatch(/en çok 12/);
    expect(m).toContain("elenmiş kalır");
    expect(m).toContain("ilk başarıdan sonra durma");
    expect(m).toContain("aynı 8'e dahildir");
    expect(m).not.toContain("iki kanala böyle");
    expect(m).not.toContain("en az 1 öğe");
    expect(m).not.toContain("haber/wiki/forum");
  });
});
