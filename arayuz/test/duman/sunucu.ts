import { serve } from "@hono/node-server";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { uygulamaKur } from "../../src/ana.js";
import { ISTEMCI_DIZINI, istemciDenetle } from "../../src/statik.js";
import { geciciKurulum, karmaCalistirici } from "../yardimci/karma.js";

// Tarayıcı duman sunucusu: yalnız geçici kökler, sahte ajan, sahte tara/topla/seslendir/sik/zaman/yt-dlp (ağ ve ücretli çağrı yok).
// Gerçek onayla/kur/kontrol/paket yalnız geçici köklerde çalışır. Gerçek isler/ kuyruk/ inceleme/ kesif/ dokunulmaz.

const PORT = 4390;
const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "duman-")));
const sil = (): void => fs.rmSync(t, { recursive: true, force: true });

try {
  istemciDenetle(ISTEMCI_DIZINI);
  const { env, medya } = geciciKurulum(t, PORT);
  const u = uygulamaKur({ env, calistirici: karmaCalistirici(medya, []), diskBosGb: () => 50 });
  let sunucu: ReturnType<typeof serve> | undefined;
  const kapat = (kod: number): void => {
    sunucu?.close();
    void u.kapat().finally(() => {
      sil();
      process.exit(kod);
    });
  };
  process.once("SIGINT", () => kapat(0));
  process.once("SIGTERM", () => kapat(0));
  sunucu = serve({ fetch: u.app.fetch, hostname: "127.0.0.1", port: u.port }, () => {
    console.log(`geçici dizin: ${t}`);
    console.log(`http://127.0.0.1:${u.port}/?b=${u.oturum.tekKullanimlik}`);
  });
  sunucu.on("error", (e: NodeJS.ErrnoException) => {
    console.error(e.code === "EADDRINUSE" ? `port ${u.port} kullanımda` : "sunucu dinlemeye başlayamadı");
    kapat(1);
  });
} catch (e) {
  console.error(e instanceof Error ? e.message : "başlatılamadı");
  sil();
  process.exit(1);
}
