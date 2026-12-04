import { cocukBaslat } from "./cocuk.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { KILIT_ILETISI } from "./butunluk.js";
import { CARTESIA_ONBELLEK_KACAGI, CARTESIA_ONBELLEK_ORTAMI, cartesiaAnahtariOku } from "./cartesia-anahtari.js";
import { GecersizGirdi, Kilitli, MotorHatasi } from "./hatalar.js";
import { muzikKimligi, muzikKoku, muzikListesiCoz, type MuzikAlGirdisi, type MuzikListesi } from "./muzik.js";
import type { OncelikKipi } from "./oncelik.js";
import { DogrulamaKaydiSemasi, type DogrulamaKaydi, type Oyun } from "./tipler.js";
import { GuncelEtiketler } from "./yayin-verisi.js";
import { adGecerli, isYolu, motorOrtami, type Kokler } from "./yollar.js";

export type Calistirici = (
  komut: string,
  arg: string[],
  s: {
    cwd: string;
    env: Record<string, string>;
    oncelik?: OncelikKipi;
    sinyal?: AbortSignal;
    /** İptalde lider erken çıksa bile aynı grupta kalan süreçleri öldür. */
    iptaldeGrubuKapat?: boolean;
    satir?: (akis: "out" | "err", metin: string) => void;
    /** Süreç başlar başlamaz (pid = süreç grubu): çökme sonrası sahipsiz grubun bulunması için kayıt tutulur. */
    basladi?: (pid: number) => void;
  },
) => Promise<{ kod: number; out: string; err: string }>;

const DAKIKA_MS = 60_000;
/**
 * Komut başına BOŞTA kalma sınırı (ms): komut stdout/stderr'e satır yazdıkça süre yeniden başlar; bu kadar sessiz kalırsa
 * süreç grubu öldürülür, `MotorHatasi("süre sınırı")`. Tabloda olmayan komut `VARSAYILAN_SURE_MS` alır.
 */
export const SURE_SINIRLARI_MS: Readonly<Record<string, number>> = {
  topla: 15 * DAKIKA_MS,
  kur: 10 * DAKIKA_MS,
  taslak: 10 * DAKIKA_MS,
  zaman: 15 * DAKIKA_MS, // model indirme
  tara: 10 * DAKIKA_MS,
  dogrula: 10 * DAKIKA_MS,
  seslendir: 10 * DAKIKA_MS,
  sik: 10 * DAKIKA_MS,
  "muzik-gecici": 10 * DAKIKA_MS,
  kontrol: 10 * DAKIKA_MS,
  paket: 10 * DAKIKA_MS,
};
export const VARSAYILAN_SURE_MS = 10 * DAKIKA_MS;
/** Çok geniş MUTLAK tavan (ms): satır yazsa bile bu süreyi aşan komut öldürülür. Tabloda olmayan komut `VARSAYILAN_MUTLAK_MS` alır. */
export const MUTLAK_SINIRLAR_MS: Readonly<Record<string, number>> = {
  topla: 6 * 60 * DAKIKA_MS,
  kur: 2 * 60 * DAKIKA_MS,
  tara: 60 * DAKIKA_MS,
};
const MOTOR_MUTLAK_SINIRLAR_MS: Readonly<Record<string, number>> = {
  ...MUTLAK_SINIRLAR_MS,
  taslak: 30 * DAKIKA_MS,
};
export const VARSAYILAN_MUTLAK_MS = 60 * DAKIKA_MS;
/** Sıra şeridi dışında çalışan kısa komutlar: süreç kaydına girmez (şerit komutunun kaydını ezmesin). */
const KAYITSIZ_KOMUTLAR = new Set(["kimlik", "onayla"]);

export type SurecKaydi = { basladi: (pid: number) => void; bitti: (pid: number) => void };
/** Zamanlayıcı: `fn`'i `ms` sonra çağırır; dönen işlev iptal eder. Testlerde enjekte edilir (varsayılan setTimeout). */
export type Zamanci = (fn: () => void, ms: number) => () => void;
const gercekZamanci: Zamanci = (fn, ms) => {
  const t = setTimeout(fn, ms);
  t.unref?.();
  return () => clearTimeout(t);
};

export type MotorSecenekleri = {
  kilitli?: () => boolean;
  cartesiaAnahtariOku?: () => Promise<string>;
  /** Boşta kalma sınırları (komut → ms). */
  sureSinirlari?: Readonly<Record<string, number>>;
  /** Mutlak tavanlar (komut → ms). */
  mutlakSinirlar?: Readonly<Record<string, number>>;
  zamanci?: Zamanci;
  surecKaydi?: SurecKaydi;
  /**
   * Ücretli `seslendir` için ayrı ("bekle" türü) kayıt: çöküş sonrası açılışta bu grup öldürülmez, bitmesi sınırlı süre
   * beklenir (ödenmiş sentez boşa gitmesin); `surecKaydi` seslendir'i hiç görmez.
   */
  bekleKaydi?: SurecKaydi;
};

const OLDURME_BEKLEME_MS = 2000;
const KAFES_TEMIZLIK_BEKLEME_MS = 5000;
// İptalde süreç çıktıktan sonra stdio'nun kapanması için en çok bu kadar beklenir (kaçan torun borunun ucunu tutabilir).
const KAPANIS_BEKLEME_MS = 3000;

function iptalHatasi(): Error {
  const e = new Error("çalıştırma iptal edildi");
  e.name = "AbortError";
  return e;
}

function grubaSinyal(pid: number, sinyal: NodeJS.Signals): boolean {
  try {
    return process.kill(-pid, sinyal);
  } catch {
    return false; // grup artık yok
  }
}

// Süreç grubuna önce SIGTERM, verilen süre dolunca SIGKILL gönderir.
function grubuOldur(pid: number, beklemeMs = OLDURME_BEKLEME_MS, sureSonu?: () => void): NodeJS.Timeout | undefined {
  if (!grubaSinyal(pid, "SIGTERM")) return undefined;
  return setTimeout(() => {
    grubaSinyal(pid, "SIGKILL");
    sureSonu?.();
  }, beklemeMs);
}

function grupKaldi(pid: number): boolean {
  try { return process.kill(-pid, 0); }
  catch (hata) { return (hata as NodeJS.ErrnoException).code !== "ESRCH"; }
}

export const MOTOR_ONCELIK_ARACLARI = ["/usr/bin/nice", "/usr/sbin/taskpolicy"] as const;
const [NICE, TASKPOLICY] = MOTOR_ONCELIK_ARACLARI;
let oncelikUyarildi = false;

function oncelikleSar(komut: string, arg: string[], kip: OncelikKipi): [string, string[]] {
  const araclar = kip === "sessiz" ? MOTOR_ONCELIK_ARACLARI : [NICE];
  for (const yol of araclar) {
    try {
      fs.accessSync(yol, fs.constants.X_OK);
      if (fs.statSync(yol).isFile()) continue;
    } catch {
      /* Araç yok veya çalıştırılamıyor. */
    }
    if (!oncelikUyarildi) {
      oncelikUyarildi = true;
      console.warn(`motor öncelik aracı kullanılamıyor: ${yol}; komut doğrudan çalıştırılıyor`);
    }
    return [komut, arg];
  }
  const niceArg = ["-n", "10", komut, ...arg];
  return kip === "sessiz" ? [TASKPOLICY, ["-c", "background", NICE, ...niceArg]] : [NICE, niceArg];
}

export const gercekCalistirici: Calistirici = (komut, arg, s) =>
  new Promise((coz, red) => {
    if (s.sinyal?.aborted) {
      red(iptalHatasi());
      return;
    }
    // nice ve taskpolicy exec ile komuta dönüşür: spawn PID'i süreç grubunun lideri kalır.
    const [program, argv] = s.oncelik === undefined ? [komut, arg] : oncelikleSar(komut, arg, s.oncelik);
    const env = s.oncelik === undefined ? s.env : { ...s.env, SHORTS_ONCELIK: s.oncelik };
    const kafesTemizligi = s.iptaldeGrubuKapat && env.LEMO_KAFES === "1";
    const cocuk = cocukBaslat(program, argv, { cwd: s.cwd, env, shell: false, detached: true }, ["ignore", "pipe", "pipe"]);
    if (cocuk.pid !== undefined) {
      try {
        s.basladi?.(cocuk.pid);
      } catch {
        /* kayıt yazılamadı; çalışma etkilenmez */
      }
    }
    let out = "";
    let err = "";
    let bitti = false;
    let iptalEdildi = false;
    let oldurmeZamanlayicisi: NodeJS.Timeout | undefined;
    let kapanisZamanlayicisi: NodeJS.Timeout | undefined;
    let iptalKapanisGoruldu = false;
    let cikti = false; // 'exit' görüldü (stdio hâlâ açık olabilir)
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

    // Lider çıkınca stdio kapanışını sınırlı süre bekle. Kafesli araçta grup kaldıysa SIGTERM süresini de tamamla.
    const iptalReddet = (): void => {
      if (bitti) return;
      iptalKapanisGoruldu = true;
      if (kafesTemizligi && oldurmeZamanlayicisi !== undefined && cocuk.pid !== undefined && grupKaldi(cocuk.pid)) return;
      clearTimeout(oldurmeZamanlayicisi);
      clearTimeout(kapanisZamanlayicisi);
      bitti = true;
      s.sinyal?.removeEventListener("abort", iptal);
      cocuk.stdout.destroy();
      cocuk.stderr.destroy();
      red(iptalHatasi());
    };
    const kapanisiBekle = (): void => {
      if (iptalEdildi && cikti && kapanisZamanlayicisi === undefined && !bitti) kapanisZamanlayicisi = setTimeout(iptalReddet, KAPANIS_BEKLEME_MS);
    };
    const iptal = (): void => {
      if (bitti || iptalEdildi) return;
      iptalEdildi = true;
      if (cocuk.pid !== undefined) {
        oldurmeZamanlayicisi = kafesTemizligi
          ? grubuOldur(cocuk.pid, KAFES_TEMIZLIK_BEKLEME_MS, () => {
              oldurmeZamanlayicisi = undefined;
              if (iptalKapanisGoruldu) iptalReddet();
            })
          : grubuOldur(cocuk.pid);
      }
      kapanisiBekle();
    };
    s.sinyal?.addEventListener("abort", iptal, { once: true });
    if (s.sinyal?.aborted) iptal();

    cocuk.stdout.setEncoding("utf8");
    cocuk.stderr.setEncoding("utf8");
    cocuk.stdout.on("data", (d: string) => {
      out += d;
      if (!iptalEdildi) satirlariAyir("out", d);
    });
    cocuk.stderr.on("data", (d: string) => {
      err += d;
      if (!iptalEdildi) satirlariAyir("err", d);
    });
    cocuk.on("error", (e) => {
      if (bitti) return;
      bitti = true;
      s.sinyal?.removeEventListener("abort", iptal);
      clearTimeout(oldurmeZamanlayicisi);
      red(e);
    });
    cocuk.on("exit", () => {
      cikti = true;
      kapanisiBekle();
    });
    cocuk.on("close", (kod, sinyal) => {
      s.sinyal?.removeEventListener("abort", iptal);
      if (iptalEdildi) {
        if (!kafesTemizligi && s.iptaldeGrubuKapat && oldurmeZamanlayicisi !== undefined && cocuk.pid !== undefined) {
          grubaSinyal(cocuk.pid, "SIGKILL");
        }
        iptalReddet();
        return;
      }
      clearTimeout(kapanisZamanlayicisi);
      if (bitti) return;
      bitti = true;
      artigiBosalt();
      const sinyalNo = sinyal ? (os.constants.signals[sinyal] ?? 0) : 0;
      coz({ kod: kod ?? 128 + sinyalNo, out, err });
    });
  });

const MASKELER: [RegExp, string][] = [
  [/sk-[A-Za-z0-9_-]{20,}/g, "sk-***"],
  [/Bearer\s+\S+/g, "Bearer ***"],
];

function maskele(metin: string, sirlar: string[] = []): string {
  const m = MASKELER.reduce((x, [desen, yerine]) => x.replace(desen, yerine), metin);
  return sirlar.reduce((x, sir) => x.split(sir).join("***"), m);
}

const URL_DESENI = /^https:\/\/\S+$/;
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
export type MotorCanliBildirim = { cesit: "ilerleme"; yuzde: number | null } | { cesit: "son_kare" };
type MotorCanliYayin = (bildirim: MotorCanliBildirim) => void;
type Secenek = { is?: string; sinyal?: AbortSignal; ekEnv?: Record<string, string>; hazirla?: () => void; canli?: MotorCanliYayin };

function canliSatir(metin: string): MotorCanliBildirim | undefined {
  if (metin === "SON_KARE") return { cesit: "son_kare" };
  const eslesme = /^ILERLEME (\d+(?:\.\d+)?)$/u.exec(metin);
  if (eslesme === null) return;
  const yuzde = Number(eslesme[1]);
  if (yuzde <= 100) return { cesit: "ilerleme", yuzde };
}

export class Motor {
  constructor(
    private readonly k: Kokler,
    private readonly c: Calistirici,
    private readonly env: Ortam,
    private readonly satir?: SatirGeriCagrisi,
    private readonly secenek: MotorSecenekleri = {},
  ) {}

  private sirlar(ekEnv?: Record<string, string>): string[] {
    return [ekEnv?.CARTESIA_API_KEY, this.env.CARTESIA_API_KEY].filter((anahtar): anahtar is string => !!anahtar);
  }

  private maske(metin: string, ekEnv?: Record<string, string>): string {
    return maskele(metin, this.sirlar(ekEnv));
  }

  private async calis(arg: string[], sec: Secenek = {}): Promise<{ out: string; err: string; kod: number }> {
    if (this.secenek.kilitli?.() === true) throw new Kilitli(KILIT_ILETISI);
    sec.hazirla?.();
    const ad = sec.is ?? null;
    const satir = this.satir;
    const komut = arg[0] ?? "";
    const sinirMs = (this.secenek.sureSinirlari ?? SURE_SINIRLARI_MS)[komut] ?? VARSAYILAN_SURE_MS;
    const mutlakMs = (this.secenek.mutlakSinirlar ?? MOTOR_MUTLAK_SINIRLAR_MS)[komut] ?? VARSAYILAN_MUTLAK_MS;
    const zamanci = this.secenek.zamanci ?? gercekZamanci;
    // Süre sınırları kendi iptal denetleyicisiyle uygulanır: kullanıcı iptali AbortError olarak kalır, süre aşımı MotorHatasi olur.
    // Boşta sınırı her çıktı satırında yeniden kurulur; mutlak tavan yenilenmez.
    const sureIptali = new AbortController();
    let sureAsildi: string | null = null;
    const asim = (neden: string): void => {
      sureAsildi = neden;
      sureIptali.abort();
    };
    const mutlakIptal = zamanci(() => asim(`mutlak tavan ${Math.round(mutlakMs / 1000)} sn aşıldı`), mutlakMs);
    let bostaIptal = zamanci(() => asim(`${Math.round(sinirMs / 1000)} sn çıktısız kaldı`), sinirMs);
    const yenile = (): void => {
      bostaIptal();
      bostaIptal = zamanci(() => asim(`${Math.round(sinirMs / 1000)} sn çıktısız kaldı`), sinirMs);
    };
    const sinyal = sec.sinyal !== undefined ? AbortSignal.any([sec.sinyal, sureIptali.signal]) : sureIptali.signal;
    const kayitsiz = KAYITSIZ_KOMUTLAR.has(komut) || (komut === "muzik" && arg[1] === "liste");
    const kayit = komut === "seslendir" ? (sec.ekEnv?.CARTESIA_API_KEY ? this.secenek.bekleKaydi : undefined)
      : kayitsiz ? undefined : this.secenek.surecKaydi;
    let pgid: number | undefined;
    try {
      const sonuc = await this.c(path.join(this.k.depo, "motor.sh"), arg, {
        cwd: this.k.depo,
        env: { ...motorOrtami(this.k, this.env), ...sec.ekEnv },
        sinyal,
        satir: (akis, metin) => {
          yenile();
          if (sec.canli !== undefined) {
            const satirMetni = metin.trim();
            const bildirim = canliSatir(satirMetni);
            if (bildirim !== undefined) {
              sec.canli(bildirim);
              return; // telemetri motor günlüğüne kopyalanmaz
            }
            if (komut === "kontrol" && satirMetni.startsWith("kareler: ")) sec.canli({ cesit: "ilerleme", yuzde: 100 });
          }
          satir?.(ad, akis, this.maske(metin, sec.ekEnv));
        },
        ...(kayit !== undefined ? {
          basladi: (pid: number) => {
            pgid = pid;
            kayit.basladi(pid);
          },
        } : {}),
      });
      if (!sec.ekEnv?.CARTESIA_API_KEY) return sonuc;
      return { kod: sonuc.kod, out: this.maske(sonuc.out, sec.ekEnv), err: this.maske(sonuc.err, sec.ekEnv) };
    } catch (h) {
      if (sureAsildi !== null && sec.sinyal?.aborted !== true) {
        throw new MotorHatasi(komut, null, [`süre sınırı: ${sureAsildi}`], `motor komutu süre sınırını aştı: ${komut}`);
      }
      if (sec.ekEnv?.CARTESIA_API_KEY && !sinyal.aborted) {
        throw new MotorHatasi(komut, null, [], "seslendirme çalıştırılamadı");
      }
      throw h;
    } finally {
      mutlakIptal();
      bostaIptal();
      if (kayit !== undefined && pgid !== undefined) {
        try {
          kayit.bitti(pgid);
        } catch {
          /* kayıt silinemedi */
        }
      }
    }
  }

  private hata(arg: string[], r: { kod: number; out: string; err: string }): MotorHatasi {
    const kaynak = r.err.trim() !== "" ? r.err : r.out;
    const canliKomut = arg[0] === "kur" || arg[0] === "kontrol";
    const satirlar = kaynak.split("\n").filter((x) => x !== "" && (!canliKomut || canliSatir(x.trim()) === undefined)).slice(-20).map((x) => this.maske(x));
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
    const arg = ["kimlik", `--oyun=${oyunAdi}`, ...(konu !== undefined ? [`--konu=${konu}`] : [])];
    const { out } = await this.basarili(arg);
    try {
      const j = JSON.parse(out.trim().split("\n").at(-1) ?? "") as Record<string, unknown>;
      if (typeof j.oyun_slug !== "string" || typeof j.varsayilan !== "boolean" || typeof j.kuyruk_dizini !== "string") {
        throw new Error("beklenen alanlar yok");
      }
      if (j.aday !== undefined && typeof j.aday !== "string") throw new Error("aday metin değil");
      return j as { oyun_slug: string; varsayilan: boolean; kuyruk_dizini: string; aday?: string };
    } catch {
      throw new MotorHatasi("kimlik", 0, [this.maske(out.slice(-300))], "kimlik çıktısı JSON değil");
    }
  }

  async tara(oyun: Oyun, tur: string, sinyal?: AbortSignal): Promise<string> {
    const arg = ["tara", `--oyun=${oyun.ad}`, `--kisa-ad=${oyun.kisa_ad}`];
    for (const t of oyun.takma_adlar) arg.push(`--takma=${t}`);
    if (oyun.yayinci !== null) arg.push(`--yayinci=${oyun.yayinci}`);
    arg.push(`--tur=${tur}`);
    const { out } = await this.basarili(arg, { sinyal });
    const satirlar = out.split("\n").filter((x) => x.startsWith("-> "));
    const yol = satirlar.at(-1)?.slice(3).trim();
    if (!yol) throw new MotorHatasi("tara", 0, [], "tarama dosyası yolu çıktıda yok");
    return yol;
  }

  async guncelEtiketleriTara(sorgu: string, sinyal: AbortSignal) {
    try {
      const { out } = await this.basarili(["tara", `--etiketler=${sorgu}`], { sinyal });
      return GuncelEtiketler.safeParse(JSON.parse(out)).data ?? [];
    } catch (h) {
      if (sinyal.aborted || h instanceof Kilitli) throw h;
      return [];
    }
  }

  async dogrula(oyun: Oyun, taramaYolu: string, ekKaynak: Record<string, string[]>, sinyal?: AbortSignal): Promise<DogrulamaKaydi[]> {
    // --ek-kaynak nargs="*": "--" ile başlayan öğe seçenek sayılır (ör. --onayla); süreçten önce doğrula.
    const ek: string[] = [];
    for (const [id, urller] of Object.entries(ekKaynak)) {
      this.adayKimligi(id);
      for (const u of urller) {
        if (!URL_DESENI.test(u)) throw new GecersizGirdi(`geçersiz ek kaynak adresi (https olmalı): ${u}`);
        ek.push(`${id}=${u}`);
      }
    }
    const arg = ["dogrula", `--oyun=${oyun.ad}`, `--tarama=${taramaYolu}`];
    if (ek.length > 0) arg.push("--ek-kaynak", ...ek);
    await this.basarili(arg, { sinyal });

    const bozuk = (ileti: string): MotorHatasi => new MotorHatasi("dogrula", 0, [ileti]);
    const kimlikler = new Set<string>();
    for (const [i, satir] of fs.readFileSync(taramaYolu, "utf8").split("\n").entries()) {
      if (satir.trim() === "") continue;
      try {
        const id = (JSON.parse(satir) as { id?: unknown }).id;
        if (typeof id === "string") kimlikler.add(id);
      } catch {
        throw bozuk(`tarama dosyasında geçersiz satır: ${i + 1}`);
      }
    }
    const dosya = path.join(path.dirname(taramaYolu), "dogrulama.json");
    let tum: Record<string, unknown>;
    try {
      tum = JSON.parse(fs.readFileSync(dosya, "utf8")) as Record<string, unknown>;
    } catch {
      throw bozuk("dogrulama.json okunamadı ya da geçersiz");
    }
    const sonuc: DogrulamaKaydi[] = [];
    for (const id of kimlikler) {
      if (!(id in tum)) continue;
      const r = DogrulamaKaydiSemasi.safeParse(tum[id]);
      if (!r.success) throw bozuk(`dogrulama.json kaydı şemaya uymuyor: ${id}`);
      sonuc.push(r.data);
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
    const arg = ["seslendir", this.isAdi(is)];
    const onbellek = await this.calis(arg, { is, sinyal, ekEnv: CARTESIA_ONBELLEK_ORTAMI });
    if (onbellek.kod === 0) return;
    if (onbellek.kod !== CARTESIA_ONBELLEK_KACAGI) throw this.hata(arg, onbellek);
    sinyal?.throwIfAborted();
    let anahtar: string;
    try {
      anahtar = await (this.secenek.cartesiaAnahtariOku?.() ?? cartesiaAnahtariOku(undefined, this.env.CARTESIA_API_KEY));
    } catch (hata) {
      sinyal?.throwIfAborted();
      const ileti = hata instanceof Error ? hata.message : "Cartesia API anahtarına erişilemedi";
      throw new MotorHatasi("seslendir", null, [ileti], ileti);
    }
    sinyal?.throwIfAborted();
    await this.basarili(arg, { is, sinyal, ekEnv: { CARTESIA_API_KEY: anahtar } });
  }

  async sik(is: string, sinyal?: AbortSignal): Promise<void> {
    await this.basarili(["sik", this.isAdi(is)], { is, sinyal });
  }

  async zaman(is: string, sinyal?: AbortSignal): Promise<void> {
    await this.basarili(["zaman", this.isAdi(is)], { is, sinyal });
  }

  async muzikGecici(is: string, sinyal?: AbortSignal): Promise<void> {
    await this.basarili(["muzik-gecici", this.isAdi(is)], { is, sinyal });
  }

  muzikKoku(): string {
    return muzikKoku(this.k.depo, this.env);
  }

  private async muzikKomutu(alt: string[], sec: Secenek = {}): Promise<string> {
    const { out } = await this.basarili(["muzik", ...alt], { ...sec, ekEnv: { MOTOR_MUZIK: this.muzikKoku() } });
    return out;
  }

  async muzikListe(): Promise<MuzikListesi> {
    return muzikListesiCoz(await this.muzikKomutu(["liste"]));
  }

  async muzikAl(g: MuzikAlGirdisi, sinyal?: AbortSignal): Promise<MuzikListesi> {
    // argparse, '-' ile başlayan değeri ayrı argv öğesiyse seçenek sayabilir.
    const secenek = (ad: string, deger: string): string[] => deger.startsWith("-") ? [`${ad}=${deger}`] : [ad, deger];
    const alt = ["al",
      ...secenek("--ad", g.ad), ...secenek("--sanatci", g.sanatci),
      ...secenek("--lisans-tur", g.lisans.tur), ...secenek("--lisans-kaynak", g.lisans.kaynak),
      ...secenek("--lisans-not", g.lisans.not),
      ...(g.tur === undefined ? [] : ["--tur", g.tur]),
    ];
    if (g.dosya.startsWith("-")) alt.push("--", g.dosya);
    else alt.splice(1, 0, g.dosya);
    return muzikListesiCoz(await this.muzikKomutu(alt, { sinyal }));
  }

  async muzikSil(kimlik: string, sinyal?: AbortSignal): Promise<MuzikListesi> {
    return muzikListesiCoz(await this.muzikKomutu(["sil", muzikKimligi(kimlik)], { sinyal }));
  }

  async muzikSec(is: string, kimlik: string | null, sinyal?: AbortSignal): Promise<void> {
    await this.muzikKomutu(["sec", this.isAdi(is), kimlik === null ? "gecici" : muzikKimligi(kimlik), "--uzerine-yaz"], { is, sinyal });
  }

  async sfxKopyala(is: string, kimlik: string, sinyal?: AbortSignal): Promise<void> {
    await this.muzikKomutu(["sfx-kopyala", this.isAdi(is), muzikKimligi(kimlik)], { is, sinyal });
  }

  async sesYeniden(is: string, sinyal?: AbortSignal): Promise<void> {
    await this.basarili(["ses-yeniden", this.isAdi(is)], { is, sinyal });
  }

  async kur(is: string, sinyal?: AbortSignal, canli?: MotorCanliYayin): Promise<void> {
    await this.basarili(["kur", this.isAdi(is)], {
      is, sinyal, canli,
      // motor.sh "kur" ana tablonun ek argv'sini iletmez. Dizin önizlemeyi kancalardan da ayırır.
      ekEnv: canli === undefined ? undefined : { MOTOR_KUR_CANLI_DIZIN: path.resolve(isYolu(this.k, is)) },
    });
  }

  async taslak(is: string, sinyal?: AbortSignal): Promise<void> {
    await this.basarili(["taslak", this.isAdi(is)], { is, sinyal });
  }

  async kontrol(is: string, sinyal?: AbortSignal, canli?: MotorCanliYayin): Promise<{ gecti: boolean; rapor: string }> {
    this.isAdi(is);
    const arg = ["kontrol", is];
    const rapor = path.join(isYolu(this.k, is), "KONTROL.md");
    const r = await this.calis(arg, {
      is,
      sinyal,
      canli,
      hazirla: () => {
        // Eski rapor süreçten önce kenara alınır: sonra KONTROL.md varsa bu çalışmanın raporudur.
        try {
          fs.renameSync(rapor, path.join(path.dirname(rapor), "KONTROL.onceki.md"));
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
        }
      },
    });
    let metin: string | null = null;
    try {
      metin = fs.readFileSync(rapor, "utf8");
    } catch {
      /* rapor yok */
    }
    if (r.kod === 0) return { gecti: true, rapor: metin ?? "" };
    if (r.kod === 1 && metin !== null) return { gecti: false, rapor: metin };
    throw this.hata(arg, r);
  }

  async paket(is: string, sinyal?: AbortSignal, inceleme = this.k.inceleme, tarih?: string): Promise<string> {
    const arg = ["paket", this.isAdi(is)];
    if (tarih !== undefined) arg.push("--tarih", tarih);
    const ekEnv = inceleme === this.k.inceleme ? undefined : { MOTOR_INCELEME: inceleme };
    const { out } = await this.basarili(arg, { is, sinyal, ekEnv });
    const ilk = out.split("\n")[0]?.trim() ?? "";
    if (ilk === "") throw new MotorHatasi("paket", 0, [], "paket dizini çıktıda yok");
    const yol = path.resolve(this.k.depo, ilk);
    if (!icinde(yol, path.resolve(inceleme)) || yol === path.resolve(inceleme)) {
      throw new MotorHatasi("paket", 0, [], `paket dizini inceleme kökünün dışında: ${yol}`);
    }
    return yol;
  }
}

// motor.sh değil, doğrudan dosya sistemi: yalnız <iş>/<alt>/ altını siler (sembolik bağ izlenmez, iş dizininin dışına çıkılmaz).
function altDiziniSil(k: Kokler, is: string, alt: "kaynak" | "ara", koru?: string): void {
  const hedef = path.join(isYolu(k, is), alt);
  let st: fs.Stats;
  try {
    st = fs.lstatSync(hedef);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return;
    throw e;
  }
  const beklenen = path.join(fs.realpathSync.native(k.isler), is, alt);
  if (st.isSymbolicLink() || fs.realpathSync.native(hedef) !== beklenen) {
    throw new GecersizGirdi(`${alt} dizini beklenen yerde değil: ${hedef}`);
  }

  if (alt === "kaynak" || !st.isDirectory()) {
    fs.rmSync(hedef, { recursive: true, force: true });
    return;
  }
  const korunanAdlar = new Set(["muzik-yedek", "muzik-degisim.json", "cekim-yeniden.json", "cekim-yedek", "varyantlar.json"]);
  let korunanVar = false;
  for (const girdi of fs.readdirSync(hedef, { withFileTypes: true })) {
    if (korunanAdlar.has(girdi.name) || girdi.name.startsWith("cekim-yedek-") || (girdi.name === koru && girdi.isDirectory())) {
      korunanVar = true;
      continue;
    }
    fs.rmSync(path.join(hedef, girdi.name), { recursive: true, force: true });
  }
  if (!korunanVar) fs.rmdirSync(hedef);
}

// yalnız <iş>/kaynak/ altını siler.
export function kaynaklariSil(k: Kokler, is: string): void {
  altDiziniSil(k, is, "kaynak");
}

// yalnız <iş>/ara/ altını siler (ara ürünler; temizlikte).
export function araSil(k: Kokler, is: string, cekimiKoru = false): void {
  altDiziniSil(k, is, "ara", cekimiKoru ? "cekim" : undefined);
}
