import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { GecersizGirdi, MotorHatasi } from "./hatalar.js";
import { DogrulamaKaydiSemasi, type DogrulamaKaydi, type Oyun } from "./tipler.js";
import { adGecerli, isYolu, motorOrtami, type Kokler } from "./yollar.js";

export type Calistirici = (
  komut: string,
  arg: string[],
  s: {
    cwd: string;
    env: Record<string, string>;
    sinyal?: AbortSignal;
    satir?: (akis: "out" | "err", metin: string) => void;
  },
) => Promise<{ kod: number; out: string; err: string }>;

const OLDURME_BEKLEME_MS = 2000;

function iptalHatasi(): Error {
  const e = new Error("çalıştırma iptal edildi");
  e.name = "AbortError";
  return e;
}

// Süreç grubunu öldürür: önce SIGTERM, 2 sn sonra hâlâ yaşıyorsa SIGKILL.
function grubuOldur(pid: number): void {
  const gonder = (sinyal: NodeJS.Signals): boolean => {
    try {
      process.kill(-pid, sinyal);
      return true;
    } catch {
      return false; // grup artık yok
    }
  };
  if (!gonder("SIGTERM")) return;
  setTimeout(() => {
    gonder("SIGKILL");
  }, OLDURME_BEKLEME_MS).unref();
}

export const gercekCalistirici: Calistirici = (komut, arg, s) =>
  new Promise((coz, red) => {
    if (s.sinyal?.aborted) {
      red(iptalHatasi());
      return;
    }
    const cocuk = spawn(komut, arg, { cwd: s.cwd, env: s.env, shell: false, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    let bitti = false;
    const tampon = { out: "", err: "" };

    const satirlariAyir = (akis: "out" | "err", parca: string): void => {
      tampon[akis] += parca;
      let i: number;
      while ((i = tampon[akis].indexOf("\n")) >= 0) {
        const satir = tampon[akis].slice(0, i);
        tampon[akis] = tampon[akis].slice(i + 1);
        s.satir?.(akis, satir);
      }
    };
    const artigiBosalt = (): void => {
      for (const akis of ["out", "err"] as const) {
        if (tampon[akis] !== "") s.satir?.(akis, tampon[akis]);
        tampon[akis] = "";
      }
    };

    const iptal = (): void => {
      if (bitti) return;
      bitti = true;
      if (cocuk.pid !== undefined) grubuOldur(cocuk.pid);
      red(iptalHatasi());
    };
    s.sinyal?.addEventListener("abort", iptal, { once: true });

    cocuk.stdout.setEncoding("utf8");
    cocuk.stderr.setEncoding("utf8");
    cocuk.stdout.on("data", (d: string) => {
      out += d;
      if (!bitti) satirlariAyir("out", d);
    });
    cocuk.stderr.on("data", (d: string) => {
      err += d;
      if (!bitti) satirlariAyir("err", d);
    });
    cocuk.on("error", (e) => {
      if (bitti) return;
      bitti = true;
      s.sinyal?.removeEventListener("abort", iptal);
      red(e);
    });
    cocuk.on("close", (kod, sinyal) => {
      s.sinyal?.removeEventListener("abort", iptal);
      if (bitti) return;
      bitti = true;
      artigiBosalt();
      coz({ kod: kod ?? (sinyal ? 128 : 1), out, err });
    });
  });

const MASKELER: [RegExp, string][] = [
  [/sk-[A-Za-z0-9_-]{20,}/g, "sk-***"],
  [/Bearer\s+\S+/g, "Bearer ***"],
];

function maskele(metin: string): string {
  return MASKELER.reduce((m, [desen, yerine]) => m.replace(desen, yerine), metin);
}

const ADAY_DESENI = /^[a-z0-9][a-z0-9-]*(--[a-z0-9][a-z0-9-]*)?$/;

function adayGecerli(aday: string): boolean {
  return ADAY_DESENI.test(aday);
}

function icinde(yol: string, kok: string): boolean {
  const g = path.relative(kok, yol);
  return !(g === ".." || g.startsWith(".." + path.sep) || path.isAbsolute(g));
}

type Ortam = Record<string, string | undefined>;
type SatirGeriCagrisi = (ad: string | null, akis: "out" | "err", metin: string) => void;
type Secenek = { is?: string; sinyal?: AbortSignal; ekEnv?: Record<string, string> };

export class Motor {
  constructor(
    private readonly k: Kokler,
    private readonly c: Calistirici,
    private readonly env: Ortam,
    private readonly satir?: SatirGeriCagrisi,
  ) {}

  private async calis(arg: string[], sec: Secenek = {}): Promise<{ out: string; err: string; kod: number }> {
    const ad = sec.is ?? null;
    const satir = this.satir;
    const r = await this.c(path.join(this.k.depo, "motor.sh"), arg, {
      cwd: this.k.depo,
      env: { ...motorOrtami(this.k, this.env), ...sec.ekEnv },
      sinyal: sec.sinyal,
      satir: satir ? (akis, metin) => satir(ad, akis, maskele(metin)) : undefined,
    });
    return r;
  }

  private hata(arg: string[], r: { kod: number; out: string; err: string }): MotorHatasi {
    const kaynak = r.err.trim() !== "" ? r.err : r.out;
    const satirlar = kaynak.split("\n").filter((x) => x !== "").slice(-20).map(maskele);
    return new MotorHatasi(arg[0] ?? "", r.kod, satirlar);
  }

  // Sıfırdan farklı çıkışı MotorHatasi yapar.
  private async basarili(arg: string[], sec: Secenek = {}): Promise<{ out: string; err: string }> {
    const r = await this.calis(arg, sec);
    if (r.kod !== 0) throw this.hata(arg, r);
    return r;
  }

  private isAdi(is: string): string {
    if (!adGecerli(is)) throw new GecersizGirdi(`geçersiz iş adı: ${is}`);
    return is;
  }

  private adayKimligi(aday: string): string {
    if (!adayGecerli(aday)) throw new GecersizGirdi(`geçersiz aday kimliği: ${aday}`);
    return aday;
  }

  async kimlik(
    oyunAdi: string,
    konu?: string,
  ): Promise<{ oyun_slug: string; varsayilan: boolean; kuyruk_dizini: string; aday?: string }> {
    const arg = ["kimlik", "--oyun", oyunAdi, ...(konu !== undefined ? ["--konu", konu] : [])];
    const { out } = await this.basarili(arg);
    try {
      const j = JSON.parse(out.trim().split("\n").at(-1) ?? "") as Record<string, unknown>;
      if (typeof j.oyun_slug !== "string" || typeof j.varsayilan !== "boolean" || typeof j.kuyruk_dizini !== "string") {
        throw new Error("beklenen alanlar yok");
      }
      if (j.aday !== undefined && typeof j.aday !== "string") throw new Error("aday metin değil");
      return j as { oyun_slug: string; varsayilan: boolean; kuyruk_dizini: string; aday?: string };
    } catch {
      throw new MotorHatasi("kimlik", 0, [maskele(out.slice(-300))], "kimlik çıktısı JSON değil");
    }
  }

  async tara(oyun: Oyun, tur: string, sinyal?: AbortSignal): Promise<string> {
    const arg = ["tara", "--oyun", oyun.ad, "--kisa-ad", oyun.kisa_ad];
    for (const t of oyun.takma_adlar) arg.push("--takma", t);
    if (oyun.yayinci !== null) arg.push("--yayinci", oyun.yayinci);
    arg.push("--tur", tur);
    const { out } = await this.basarili(arg, { sinyal });
    const satirlar = out.split("\n").filter((x) => x.startsWith("-> "));
    const yol = satirlar.at(-1)?.slice(3).trim();
    if (!yol) throw new MotorHatasi("tara", 0, [], "tarama dosyası yolu çıktıda yok");
    return yol;
  }

  async dogrula(oyun: Oyun, taramaYolu: string, ekKaynak: Record<string, string[]>): Promise<DogrulamaKaydi[]> {
    const arg = ["dogrula", "--oyun", oyun.ad, "--tarama", taramaYolu];
    const ek = Object.entries(ekKaynak).flatMap(([id, urller]) => urller.map((u) => `${id}=${u}`));
    if (ek.length > 0) arg.push("--ek-kaynak", ...ek);
    await this.basarili(arg);

    const kimlikler = new Set<string>();
    for (const s of fs.readFileSync(taramaYolu, "utf8").split("\n")) {
      if (s.trim() === "") continue;
      const id = (JSON.parse(s) as { id?: unknown }).id;
      if (typeof id === "string") kimlikler.add(id);
    }
    const dosya = path.join(path.dirname(taramaYolu), "dogrulama.json");
    let tum: Record<string, unknown>;
    try {
      tum = JSON.parse(fs.readFileSync(dosya, "utf8")) as Record<string, unknown>;
    } catch {
      throw new MotorHatasi("dogrula", 0, [], "dogrulama.json okunamadı");
    }
    const sonuc: DogrulamaKaydi[] = [];
    for (const id of kimlikler) {
      if (id in tum) sonuc.push(DogrulamaKaydiSemasi.parse(tum[id]));
    }
    return sonuc;
  }

  async onayla(aday: string): Promise<void> {
    await this.basarili(["onayla", this.adayKimligi(aday)]);
  }

  async topla(is: string, aday: string, sinyal?: AbortSignal): Promise<void> {
    await this.basarili(["topla", this.isAdi(is), this.adayKimligi(aday)], { is, sinyal });
  }

  async seslendir(is: string, sinyal?: AbortSignal): Promise<void> {
    const anahtar = this.env.CARTESIA_API_KEY;
    const ekEnv = anahtar ? { CARTESIA_API_KEY: anahtar } : undefined;
    await this.basarili(["seslendir", this.isAdi(is)], { is, sinyal, ekEnv });
  }

  async sik(is: string): Promise<void> {
    await this.basarili(["sik", this.isAdi(is)], { is });
  }

  async zaman(is: string): Promise<void> {
    await this.basarili(["zaman", this.isAdi(is)], { is });
  }

  async muzikGecici(is: string): Promise<void> {
    await this.basarili(["muzik-gecici", this.isAdi(is)], { is });
  }

  async kur(is: string, sinyal?: AbortSignal): Promise<void> {
    await this.basarili(["kur", this.isAdi(is)], { is, sinyal });
  }

  async kontrol(is: string): Promise<{ gecti: boolean; rapor: string }> {
    this.isAdi(is);
    // Dosya sistemi zaman damgası çözünürlüğüne (1 sn'ye kadar) karşı başlangıç saniyeye yuvarlanır.
    const baslangic = Math.floor(Date.now() / 1000) * 1000;
    const arg = ["kontrol", is];
    const r = await this.calis(arg, { is });
    const rapor = path.join(isYolu(this.k, is), "KONTROL.md");
    const oku = (): string => fs.readFileSync(rapor, "utf8");
    if (r.kod === 0) {
      let metin = "";
      try {
        metin = oku();
      } catch {
        /* rapor yoksa boş */
      }
      return { gecti: true, rapor: metin };
    }
    if (r.kod === 1) {
      try {
        if (fs.statSync(rapor).mtimeMs >= baslangic) return { gecti: false, rapor: oku() };
      } catch {
        /* rapor yok */
      }
    }
    throw this.hata(arg, r);
  }

  async paket(is: string): Promise<string> {
    const arg = ["paket", this.isAdi(is)];
    const { out } = await this.basarili(arg, { is });
    const ilk = out.split("\n")[0]?.trim() ?? "";
    if (ilk === "") throw new MotorHatasi("paket", 0, [], "paket dizini çıktıda yok");
    const yol = path.resolve(this.k.depo, ilk);
    if (!icinde(yol, path.resolve(this.k.inceleme)) || yol === path.resolve(this.k.inceleme)) {
      throw new MotorHatasi("paket", 0, [], `paket dizini inceleme kökünün dışında: ${yol}`);
    }
    return yol;
  }
}

// motor.sh değil, doğrudan dosya sistemi: yalnız <iş>/kaynak/ altını siler.
export function kaynaklariSil(k: Kokler, is: string): void {
  const hedef = path.join(isYolu(k, is), "kaynak");
  let st: fs.Stats;
  try {
    st = fs.lstatSync(hedef);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return;
    throw e;
  }
  const beklenen = path.join(fs.realpathSync.native(k.isler), is, "kaynak");
  if (st.isSymbolicLink() || fs.realpathSync.native(hedef) !== beklenen) {
    throw new GecersizGirdi(`kaynak dizini beklenen yerde değil: ${hedef}`);
  }
  fs.rmSync(hedef, { recursive: true, force: true });
}
