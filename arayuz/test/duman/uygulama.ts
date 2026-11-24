import { spawn, spawnSync } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Uygulamalı duman: paketlenmiş Shorts Stüdyo.app'i duman sunucusuyla (STUDYO_SUNUCU=duman) başlatır.
// Yalnız geçici kökler ve sahte ajan; ağ ve ücretli çağrı yok. `--dene`: açılışı doğrular, uygulamayı kibarca kapatır, kalıntıya bakar.
// Çalışırken depoda dosya düzenlemeyin ya da derlemeyin (bütünlük kapısı kalıcı kilitler).

const DEPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const PAKETLE = path.join(DEPO, "masaustu", "paketle.sh");
const port = process.env.ARAYUZ_PORT ?? "4390";
const dene = process.argv.includes("--dene");

const bekle = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const hata = (ileti: string): never => {
  console.error(`duman: ${ileti}`);
  process.exit(1);
};

function portAcik(): Promise<boolean> {
  return new Promise((coz) => {
    const s = net.connect({ host: "127.0.0.1", port: Number(port) });
    s.once("connect", () => (s.destroy(), coz(true)));
    s.once("error", () => coz(false));
  });
}

// Yalnız BU deponun ve BU portun duman sunucusu süreçleri: başka oturumun sunucusu sayılmaz.
// Komut satırı göreli (`test/duman/sunucu.ts`) olduğundan çalışma dizini (`<depo>/arayuz`) ve ortamdaki ARAYUZ_PORT ile ayırt edilir.
function bizimSunucular(): number[] {
  const p = spawnSync("pgrep", ["-f", "test/duman/sunucu.ts"], { encoding: "utf8" });
  const pidler = p.stdout.split("\n").map(Number).filter((n) => Number.isInteger(n) && n > 0 && n !== process.pid);
  return pidler.filter((pid) => {
    const l = spawnSync("lsof", ["-a", "-d", "cwd", "-Fn", "-p", String(pid)], { encoding: "utf8", env: { ...process.env, LC_ALL: "en_US.UTF-8" } });
    if (!l.stdout.split("\n").includes(`n${path.join(DEPO, "arayuz")}`)) return false;
    const e = spawnSync("ps", ["eww", "-p", String(pid)], { encoding: "utf8" });
    return new RegExp(`(^|\\s)ARAYUZ_PORT=${port}(\\s|$)`).test(e.stdout);
  });
}

async function durumKodu(): Promise<{ kod: number; govde: string } | undefined> {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/durum`, { signal: AbortSignal.timeout(3000) });
    return { kod: r.status, govde: await r.text() };
  } catch {
    return undefined;
  }
}

async function main(): Promise<void> {
  if (spawnSync(PAKETLE, ["--guncel-mi"], { stdio: "ignore" }).status !== 0) {
    if (spawnSync(PAKETLE, [], { stdio: "inherit" }).status !== 0) hata("paketleme başarısız");
  }
  const yolSonucu = spawnSync(PAKETLE, ["--uygulama-yolu"], { encoding: "utf8" });
  const uygulama = yolSonucu.stdout.trim();
  if (yolSonucu.status !== 0 || !uygulama) hata("uygulama yolu alınamadı");
  if (await portAcik()) hata(`port ${port} zaten kullanımda; başka bir ARAYUZ_PORT seçin`);

  const cocuk = spawn(path.join(uygulama, "Contents", "MacOS", "ShortsStudyo"), [], {
    stdio: "inherit",
    env: { ...process.env, ARAYUZ_TEST: "1", UV_OFFLINE: "1", ARAYUZ_PORT: port, STUDYO_SUNUCU: "duman", STUDYO_DEPO: DEPO },
  });
  let cikti = false;
  const cikis = new Promise<number | null>((coz) => {
    cocuk.once("exit", (kod, sinyal) => {
      cikti = true;
      coz(kod ?? (sinyal ? 128 : 1));
    });
    cocuk.once("error", () => {
      cikti = true;
      coz(1);
    });
  });
  const durdur = (): void => {
    if (!cikti) cocuk.kill("SIGTERM");
  };
  // Her çıkış yolunda (hata, sinyal) uygulama sahipsiz kalmaz. Kesilen koşu "başarısız uygulama" diye yanlış raporlanmaz.
  let kesildi: string | undefined;
  for (const sinyal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
    process.on(sinyal, () => {
      kesildi ??= sinyal;
      durdur();
    });
  }
  process.on("exit", durdur);

  if (!dene) {
    const kod = await cikis;
    const kalinti = await sonKontrol();
    if (kalinti) hata(kalinti);
    process.exit(kod === 0 ? 0 : kod ?? 1);
  }

  // --dene: 403 "oturum gerekli" dönene dek (≤ 90 sn)
  const son = Date.now() + 90_000;
  let hazir = false;
  while (Date.now() < son && !cikti && !kesildi) {
    const d = await durumKodu();
    if (d?.kod === 403 && d.govde.includes("oturum gerekli")) {
      hazir = true;
      break;
    }
    await bekle(500);
  }
  if (!hazir) {
    const erkenCikti = cikti; // durdur()'dan ÖNCE: gerçek zaman aşımı "çıktı" diye yanlış raporlanmasın
    durdur();
    await Promise.race([cikis, bekle(20_000)]);
    if (!cikti) cocuk.kill("SIGKILL");
    await bitir(kesildi ? `kesildi (${kesildi})` : erkenCikti ? "uygulama sunucu hazır olmadan çıktı" : "sunucu 90 sn içinde hazır olmadı", kesildi !== undefined);
  }
  await bekle(3000); // oturum açılsın
  if (kesildi) {
    // Kesinti uygulamaya SIGTERM'i zaten yolladı (sinyal işleyicisi); kibarca kapanması için aynı süre tanınır, sonra SIGKILL.
    await Promise.race([cikis, bekle(20_000)]);
    if (!cikti) cocuk.kill("SIGKILL");
    await bitir(`kesildi (${kesildi})`, true);
  }
  if (cikti) await bitir("uygulama beklenmedik biçimde çıktı");
  durdur();
  const sonuc = await Promise.race([cikis, bekle(20_000).then(() => "zaman" as const)]);
  if (kesildi) {
    // Son beklemede gelen kesinti: çıkış kodu/zaman aşımı "başarısız uygulama" diye yanlış raporlanmaz.
    if (!cikti) cocuk.kill("SIGKILL");
    await bitir(`kesildi (${kesildi})`, true);
  }
  if (sonuc === "zaman") {
    cocuk.kill("SIGKILL");
    await bitir("uygulama SIGTERM'den sonra 20 sn içinde çıkmadı");
  }
  if (sonuc !== 0) await bitir(`uygulama çıkış kodu ${String(sonuc)} (0 beklenirdi)`);
  const kalinti = await sonKontrol();
  if (kalinti) hata(kalinti);
  console.log("duman: tamam");
  process.exit(0);
}

/** Başarısızlık: ASIL neden ilk yazılır, kalıntı denetimi sonra (kalıntı nedeni gölgelemez); her çıkış yolunda kalıntıya bakılır. */
async function bitir(neden: string, kesilme = false): Promise<never> {
  console.error(`duman: ${neden}`);
  const kalinti = await sonKontrol();
  if (kalinti) console.error(`duman: ${kalinti}`);
  return process.exit(kesilme ? 130 : 1);
}

async function sonKontrol(): Promise<string | undefined> {
  // Uygulama çıktıktan sonra sunucu grubunun kapanması için kısa süre tanı.
  const son = Date.now() + 5000;
  while (Date.now() < son && (bizimSunucular().length > 0 || (await portAcik()))) await bekle(250);
  const kalan = bizimSunucular();
  if (kalan.length > 0) return `uygulama çıktı ama duman sunucusu kaldı (pid ${kalan.join(", ")})`;
  if (await portAcik()) return `uygulama çıktı ama port ${port} hâlâ açık`;
  return undefined;
}

void main();
