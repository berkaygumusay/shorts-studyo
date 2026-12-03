import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it, vi } from "vitest";
import { animasyonAraci, bolumBuild, geciciOnizlemeBolumu } from "../src/animasyon/araclar.js";
import { sahneKoduYaz } from "../src/animasyon/sahne-kodu.js";
import { gercekCalistirici, type Calistirici } from "../src/motor.js";

const kaynak = fileURLToPath(new URL("../../", import.meta.url));
const sinyal = () => new AbortController().signal;

it("kabuk araçlarına kafes ayarlarını geçirir ve gelen ortamda kafesi zorunlu kılar", async () => {
  const depo = fs.mkdtempSync(path.join(os.tmpdir(), "bid-arac-"));
  try {
    fs.writeFileSync(path.join(depo, "ayar.json"), JSON.stringify({ animasyon: { kafes_sure_sn: 35, yapim_azami_sn: 72 } }));
    fs.writeFileSync(path.join(depo, "build.sh"), "");
    const calistirici = vi.fn<Calistirici>(async () => ({ kod: 0, out: "", err: "" }));
    const b = { depo, calistirici, ortam: { LEMO_KAFES: "0", LEMO_KAFES_SURE_SN: "1" } };
    await bolumBuild(b, depo, ["check"], sinyal());
    await animasyonAraci(b, "karistir.sh", [depo], sinyal());
    expect(calistirici.mock.calls.map(([komut, args, { env }]) => [komut, path.basename(args[0]!), args.slice(1), env.LEMO_KAFES, env.LEMO_KAFES_SURE_SN])).toEqual([
      ["/bin/sh", "build.sh", ["check"], "1", "35"],
      ["/bin/sh", "karistir.sh", [depo], "1", "35"],
    ]);
  } finally {
    fs.rmSync(depo, { recursive: true, force: true });
  }
});

it("tam yapımın dış süresi dolunca gerçek çalıştırıcı tüm süreç grubunu öldürür", async () => {
  const depo = fs.mkdtempSync(path.join(os.tmpdir(), "bid-sure-"));
  const oldur = vi.spyOn(process, "kill");
  try {
    fs.writeFileSync(path.join(depo, "ayar.json"), JSON.stringify({ animasyon: { kafes_sure_sn: 900, yapim_azami_sn: 0.5 } }));
    fs.writeFileSync(path.join(depo, "build.sh"), "#!/bin/sh\n/bin/sh -c 'trap \"\" TERM; exec /bin/sleep 10' >/dev/null 2>&1 &\nwait\n");
    let pid: number | undefined;
    const calistirici: Calistirici = (komut, argv, s) =>
      gercekCalistirici(komut, argv, { ...s, basladi: (baslayan) => { pid = baslayan; } });
    await expect(bolumBuild({ depo, calistirici, ortam: {} }, depo, [], sinyal())).rejects.toThrow(/zaman aşımı/);
    expect(pid).toBeGreaterThan(0);
    expect(oldur).toHaveBeenCalledWith(-pid!, "SIGTERM");
    expect(oldur).toHaveBeenCalledWith(-pid!, "SIGKILL");
  } finally {
    oldur.mockRestore();
    fs.rmSync(depo, { recursive: true, force: true });
  }
}, 10_000);

it.skipIf(process.platform !== "darwin" ||
  !fs.existsSync(path.join(kaynak, "animasyon/lemo-opuscar/node_modules/playwright-core/package.json")))(
  "macOS'ta gerçek lemo ile kafesli build.sh check çalışır",
  async (t) => {
    await geciciOnizlemeBolumu(kaynak, async (ep) => {
      fs.cpSync(path.join(kaynak, "animasyon/sablon"), ep, { recursive: true });
      fs.mkdirSync(path.join(ep, "fonts"), { recursive: true });
      fs.copyFileSync(path.join(kaynak, "montaj/font/Montserrat.ttf"), path.join(ep, "fonts/Montserrat.ttf"));
      const profil = "animasyon/profiller/shorts-reels.json";
      fs.writeFileSync(path.join(ep, "bolum.json"), JSON.stringify({ profil }));
      fs.writeFileSync(path.join(ep, "script/kanal.json"), JSON.stringify({
        program_adi: "Test", kapanis_kunyesi: "BID",
        profil: JSON.parse(fs.readFileSync(path.join(kaynak, profil), "utf8")),
      }));
      sahneKoduYaz(ep, {
        sahne_js: fs.readFileSync(path.join(ep, "src/sahne.js"), "utf8"),
        kapak_js: fs.readFileSync(path.join(ep, "src/kapak.js"), "utf8"),
        notlar: [],
      });
      const sonuc = await bolumBuild({ depo: kaynak, calistirici: gercekCalistirici, ortam: {
        PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin:/opt/homebrew/bin`,
        HOME: os.homedir(),
      } }, ep, ["check"], AbortSignal.timeout(25_000));
      expect(sonuc.err).toContain("[kafes] .ajan-kodu:");
      if (sonuc.kod !== 0 && /listen EPERM[^\n]*127\.0\.0\.1/.test(sonuc.err)) {
        t.skip(true, "çalışma ortamı 127.0.0.1 dinleme izni vermiyor (EPERM)");
      }
      expect(sonuc.kod, sonuc.err + sonuc.out).toBe(0);
      expect(sonuc.out).toContain("güvenli alan ihlali: 0");
      expect(sonuc.out).toContain("check: ok");
    });
  },
  30_000,
);
