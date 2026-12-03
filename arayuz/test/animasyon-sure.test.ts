import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as bekle } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { AnimasyonAracHatasi, animasyonAraci, bolumBuild } from "../src/animasyon/araclar.js";
import { gercekCalistirici, type Calistirici } from "../src/motor.js";

async function pidYok(pid: number): Promise<void> {
  const son = performance.now() + 1500;
  while (performance.now() < son) {
    try { process.kill(pid, 0); }
    catch (hata) {
      expect((hata as NodeJS.ErrnoException).code).toBe("ESRCH");
      return;
    }
    await bekle(25);
  }
  throw new Error(`süreç hâlâ yaşıyor: ${pid}`);
}

it.concurrent.each([true, false].flatMap(kafes => [
  { kafes, ad: "lider çıkar, torun boruyu açık tutar", kip: "torun", betik: "build.sh" },
  { kafes, ad: "lider done sonrası asılı kalır", kip: "lider", betik: "karistir.sh" },
  { kafes, ad: "torun TERM'i yok sayar", kip: "inatçı", betik: "build.sh" },
]))("dış süre, kafes=$kafes: $ad", async ({ kafes, kip, betik }) => {
  const depo = fs.mkdtempSync(path.join(os.tmpdir(), "animasyon-sure-"));
  const pidDosyasi = path.join(depo, "beklenen.pid");
  let pgid: number | undefined;
  const calistirici: Calistirici = (komut, argv, secenekler) =>
    gercekCalistirici(komut, argv, {
      ...secenekler,
      // Üretimde kafes zorunlu. Aynı süre yolunu kafessiz süreç temizliğiyle de dene.
      env: { ...secenekler.env, LEMO_KAFES: kafes ? "1" : "0" },
      basladi: pid => { pgid = pid; },
      satir: (akis, satir) => { if (akis === "out") cikan.push(satir); },
    });
  const cikan: string[] = [];
  const sinyal = new AbortController();
  try {
    fs.writeFileSync(path.join(depo, "ayar.json"), JSON.stringify({ animasyon: { yapim_azami_sn: 1 } }));
    const konum = betik === "build.sh" ? depo : path.join(depo, "animasyon/araclar");
    fs.mkdirSync(konum, { recursive: true });
    const surec = kip === "lider"
      ? `printf '%s\n' "$$" > "$PID_DOSYASI"\nprintf 'done çıktı\n'\nexec /bin/sleep 600\n`
      : `${kip === "inatçı" ? "trap '' TERM\n" : ""}/bin/sleep 600 &\nprintf '%s\n' "$!" > "$PID_DOSYASI"\nprintf 'done çıktı\n'\nexit 0\n`;
    fs.writeFileSync(path.join(konum, betik), surec);
    const ortam = { depo, calistirici, ortam: { PID_DOSYASI: pidDosyasi } };
    const baslangic = performance.now();
    const sonuc = betik === "build.sh" ? bolumBuild(ortam, depo, [], sinyal.signal)
      : animasyonAraci(ortam, "karistir.sh", [], sinyal.signal);
    const hata = await sonuc.catch((neden: unknown) => neden);
    expect(hata).toBeInstanceOf(AnimasyonAracHatasi);
    expect((hata as Error).message).toBe(`${betik} zaman aşımına uğradı`);
    expect(cikan).toEqual(["done çıktı"]);
    const sure = performance.now() - baslangic;
    expect(sure).toBeGreaterThanOrEqual(900);
    expect(sure).toBeLessThan(7500);
    if (kip === "inatçı") expect(sure).toBeGreaterThan(kafes ? 5500 : 2500);
    const pid = Number(fs.readFileSync(pidDosyasi, "utf8"));
    expect(pid).toBeGreaterThan(1);
    await pidYok(pid);
  } finally {
    sinyal.abort();
    if (pgid !== undefined) {
      try { process.kill(-pgid, "SIGKILL"); } catch { /* grup zaten kapandı */ }
    }
    fs.rmSync(depo, { recursive: true, force: true });
  }
}, 10_000);

const python = fileURLToPath(new URL("../../animasyon/lemo-opuscar/.venv/bin/python", import.meta.url));
const bekci = fileURLToPath(new URL("../../animasyon/araclar/bekci.py", import.meta.url));

it.skipIf(!fs.existsSync(python))("Stüdyo'nun daha kısa dış süresi, bekçinin ayrı render grubunu da kapatır", async () => {
  const depo = fs.mkdtempSync(path.join(os.tmpdir(), "animasyon-ic-bekci-"));
  const pidDosyasi = path.join(depo, "render.pid");
  try {
    fs.writeFileSync(path.join(depo, "ayar.json"), JSON.stringify({ animasyon: { yapim_azami_sn: 1 } }));
    fs.writeFileSync(path.join(depo, "build.sh"), `
      "$PY" -B "$BEKCI" --done-sonrasi 60 --toplam 3600 -- /bin/sh -c '
        trap "" TERM
        printf "%s\\n" "$$" > "$PID_DOSYASI"
        printf "done çıktı\\n"
        exec /bin/sleep 600
      '
    `);
    await expect(bolumBuild({ depo, calistirici: gercekCalistirici, ortam: {
      PY: python, BEKCI: bekci, PID_DOSYASI: pidDosyasi,
    } }, depo, [], new AbortController().signal)).rejects.toThrow("build.sh zaman aşımına uğradı");
    await pidYok(Number(fs.readFileSync(pidDosyasi, "utf8")));
  } finally {
    if (fs.existsSync(pidDosyasi)) {
      const pid = Number(fs.readFileSync(pidDosyasi, "utf8"));
      if (pid > 1) {
        try { process.kill(-pid, "SIGKILL"); } catch { /* grup zaten kapandı */ }
      }
    }
    fs.rmSync(depo, { recursive: true, force: true });
  }
}, 10_000);
