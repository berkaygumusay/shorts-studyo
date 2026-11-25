import { serve } from "@hono/node-server";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { uygulamaKur } from "../../src/ana.js";
import { geciciKurulum, karmaCalistirici, kayitliSahteAjan } from "../yardimci/karma.js";

// Native uygulama duman sunucusu (STUDYO_SUNUCU=duman): yalnız geçici kökler, sahte ajan, sahte tara/topla/seslendir/sik/zaman/yt-dlp (ağ ve ücretli çağrı yok).
// Gerçek onayla/kur/kontrol/paket yalnız geçici köklerde çalışır. Gerçek isler/ kuyruk/ inceleme/ kesif/ dokunulmaz.

// Sahte ajanın gerçek depoya yazma korumasını (ARAYUZ_TEST) ve çevrimdışı uv'yi açar. Okuma çağrı anında yapılır; npm betiği de ayarlar.
process.env.ARAYUZ_TEST = "1";
process.env.UV_OFFLINE = "1";

const PORT = Number(process.env.ARAYUZ_PORT ?? "4390");
const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "duman-")));
const sil = (): void => {
  try {
    fs.rmSync(t, { recursive: true, force: true });
  } catch {
    /* en iyi çaba */
  }
};
process.on("exit", sil);
process.on("uncaughtException", (e) => {
  console.error(e instanceof Error ? e.message : "beklenmeyen hata");
  sil();
  process.exit(1);
});
process.on("unhandledRejection", (e) => {
  console.error(e instanceof Error ? e.message : "beklenmeyen ret");
  sil();
  process.exit(1);
});

try {
  const { env, medya } = geciciKurulum(t, PORT);
  if (process.env.ARAYUZ_TEST !== "1" || process.env.UV_OFFLINE !== "1" || env.ARAYUZ_TEST !== "1" || env.UV_OFFLINE !== "1") {
    throw new Error("duman: ARAYUZ_TEST=1 ve UV_OFFLINE=1 olmadan başlamaz");
  }
  // "Önceki videolar" denemesi: uygulamanın üretmediği tek sahte paket (yalnız bu geçici dizinde; gerçek inceleme/ dokunulmaz).
  // Video: sentetik kaynak klibin kopyası (ağ yok). Metinler bilerek "SAHTE" diye işaretlidir.
  const onceki = path.join(env.MOTOR_INCELEME!, "2026-11-21-onceki-ornek");
  fs.mkdirSync(onceki);
  fs.copyFileSync(medya.kaynakA, path.join(onceki, "onceki-ornek.mp4"));
  fs.writeFileSync(
    path.join(onceki, "YAYIN.md"),
    [
      "# YAYIN — onceki-ornek (SAHTE duman paketi)",
      "",
      "## Başlık önerileri",
      "",
      "1. SAHTE başlık bir",
      "2. SAHTE başlık iki",
      "3. SAHTE başlık üç",
      "",
      "## Açıklama taslağı",
      "",
      "```",
      "SAHTE açıklama.",
      "",
      "Clips:",
      "- Örnek kanal: https://example.test/video",
      "```",
      "",
      "## Sabit yorum önerisi",
      "",
      "```",
      "SAHTE sabit yorum.",
      "```",
      "",
    ].join("\n"),
  );
  fs.writeFileSync(path.join(onceki, "KONTROL.md"), "# Kontrol (SAHTE duman paketi)\n\nBu rapor yalnız deneme içindir.\n");

  const u = uygulamaKur({ env, ajan: kayitliSahteAjan(), calistirici: karmaCalistirici(medya, []), diskBosGb: () => 50 });
  if (u.bulunamayanAraclar.length > 0) console.warn(`korunmayan araçlar (PATH'te bulunamadı): ${u.bulunamayanAraclar.join(", ")}`);
  let sunucu: ReturnType<typeof serve> | undefined;
  let kapaniyor = false;
  const kapat = (kod: number): void => {
    if (kapaniyor) return; // tekrarlayan sinyaller kapanışı bölmez; temizlik tamamlanır (arayuz/src/ana.ts ile aynı kural)
    kapaniyor = true;
    sunucu?.close();
    void u.kapat().finally(() => {
      sil();
      process.exit(kod);
    });
  };
  for (const sinyal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(sinyal, () => kapat(0));
  sunucu = serve({ fetch: u.app.fetch, hostname: "127.0.0.1", port: u.port }, () => {
    console.log(`geçici dizin: ${t}`);
    console.log(`http://127.0.0.1:${u.port}/?b=${u.oturum.tekKullanimlik}`);
  });
  const kilitSn = Number(process.env.DUMAN_KILITLE_SN ?? "0");
  if (Number.isFinite(kilitSn) && kilitSn > 0) {
    // Kilit perdesi denemesi: bütünlük kapısı elle kilitlenir.
    setTimeout(() => u.butunluk.kilitle("duman: elle tetiklenen kilit"), kilitSn * 1000).unref();
  }
  sunucu.on("error", (e: NodeJS.ErrnoException) => {
    console.error(e.code === "EADDRINUSE" ? `port ${u.port} kullanımda` : "sunucu dinlemeye başlayamadı");
    kapat(1);
  });
} catch (e) {
  console.error(e instanceof Error ? e.message : "başlatılamadı");
  sil();
  process.exit(1);
}
