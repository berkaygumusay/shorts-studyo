// Gerçek ajan: Claude Agent SDK + Seatbelt kum havuzu + süreç grubu kapanışı.
// Ajan çıktısı, stderr ve SDK hata metni hiçbir iletiye girmez; jeton yalnız ajan sürecinin ortamındadır.
import { cocukBekle } from "./cocuk.js";
import { createHash } from "node:crypto";
import { chmodSync, closeSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeSync } from "node:fs";
import os from "node:os";
import { basename, dirname, join } from "node:path";
import { query, type HookCallback, type Options, type SDKMessage, type SDKResultMessage } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import type { Ajan, AjanAsamasi, AjanIstegi, AjanSinirlari, AjanSonucu } from "./ajan.js";
import { ASAMA_ARACLARI, RET_NEDENI, TUM_ARACLAR, YAPILANDIRILMIS_CIKTI_ARACI, aracKarari } from "./ajan-izinleri.js";
import type { AjanModelleri } from "./ajan-modelleri.js";
import { duzDosyaOku } from "./duz-dosya.js";
import { AjanCiktiHatasi, AjanGirisHatasi, AjanKactiHatasi, AjanOturumYokHatasi, AjanSinirHatasi } from "./hatalar.js";
import {
  CLI_EK_CALISTIRILABILIR,
  SANDBOX_EXEC,
  ajanOrtami,
  ataylaGercekYol,
  grubuSonlandir,
  grupYasiyor,
  kumHavuzundaBaslat,
  ortamiDenetle,
  profilUret,
  sdkOrtaminiSuz,
} from "./kum-havuzu.js";

export type Sorgu = (p: { prompt: string; options: Options }) => AsyncIterable<SDKMessage>;

/** CLI `--json-schema` üst düzey `$schema` anahtarını reddeder (Görev 1). */
export function ciktiSemasi(sema: z.ZodType): Record<string, unknown> {
  const { $schema: _atla, ...kalan } = z.toJSONSchema(sema, { unrepresentable: "any" }) as Record<string, unknown>;
  void _atla;
  return kalan;
}

export type GercekAjanBagimliliklari = {
  cliYolu: string;
  jeton: string;
  ajanEvi: string;
  /** Kayıt dosyası bu kökün gerçek yolundan türetilir (kök başına ayrı kayıt). */
  isler: string;
  istemDizini: string;
  sinirlar: AjanSinirlari;
  modeller: Pick<AjanModelleri, "coz">;
  kilitle: (neden: string) => void;
  korunanKokler: string[];
  ev?: string;
  geciciKok?: string;
  sorgu?: Sorgu;
  /** Yalnız testler. */
  ekCalistirilabilir?: string[];
  sonlandirma?: { terimMs: number; azamiMs: number };
  /** Yalnız testler. */
  baslangicOku?: (pid: number) => string | null;
  /** Yalnız testler. */
  sonlandir?: (pgid: number) => Promise<boolean>;
};

function iptalHatasi(): Error {
  const h = new Error("istek iptal edildi");
  h.name = "AbortError";
  return h;
}

/** CLI 2.1.330: `--resume <kimlik>` yoksa "No conversation found with session ID: <kimlik>" yazıp çıkar. */
const OTURUM_YOK = "No conversation found with session ID";
const oturumYokMu = (m: string): boolean => m.includes(OTURUM_YOK);

export function sonucuCevir<T>(
  asama: AjanAsamasi,
  sonuc: SDKResultMessage | undefined,
  sema: z.ZodType<T>,
  sureDoldu: boolean,
  oturumVardi = false,
): AjanSonucu<T> {
  if (sureDoldu) throw new AjanSinirHatasi(asama, "sure");
  if (sonuc === undefined) throw new AjanCiktiHatasi(asama, "ajan sonuç vermedi");
  // Geçerli yapılandırılmış çıktı varken `result` metni (ajan denetimli) giriş hatası sayılmaz.
  const cikti = sonuc.subtype === "success" && !sonuc.is_error && sonuc.structured_output !== undefined;
  if (!cikti) {
    const metin = sonuc.subtype === "success" ? String(sonuc.result ?? "") : (sonuc.errors ?? []).map(String).join("\n");
    if (metin.includes("Not logged in") || metin.includes("/login")) throw new AjanGirisHatasi();
    if (oturumVardi && oturumYokMu(metin)) throw new AjanOturumYokHatasi();
  }
  switch (sonuc.subtype) {
    case "error_max_turns":
      throw new AjanSinirHatasi(asama, "tur");
    case "error_max_budget_usd":
      throw new AjanSinirHatasi(asama, "butce");
    case "error_during_execution":
    case "error_max_structured_output_retries":
      throw new AjanCiktiHatasi(asama, "ajan çıktı üretemedi");
    case "success":
      break;
  }
  if (sonuc.is_error) throw new AjanCiktiHatasi(asama, "ajan hata ile bitti");
  if (sonuc.structured_output === undefined) throw new AjanCiktiHatasi(asama, "yapılandırılmış çıktı yok");
  const r = sema.safeParse(sonuc.structured_output);
  if (!r.success) {
    const ayrinti = r.error.issues.map((s) => `${s.path.map(String).join(".")}: ${s.message}`).join("; ");
    throw new AjanCiktiHatasi(asama, ayrinti);
  }
  return { cikti: r.data, oturum: sonuc.session_id };
}

/**
 * Çalışan ajan kaydı: kum havuzundaki ajanın yazabildiği ajan evinin DIŞINDA durur
 * (`<ev>/Library/Application Support/shorts-studyo-kayit/<sha256(realpath isler)[0:16]>.json`, dizin 0700, dosya 0600).
 * Kayıt `isler` köküne göre ayrıdır: başka köklerde çalışan ikinci bir sunucu birincininkine dokunmaz.
 */
export const KAYIT_DIZIN_ADI = "shorts-studyo-kayit";

export function kayitDizini(ev: string): string {
  return join(ev, "Library", "Application Support", KAYIT_DIZIN_ADI);
}

/** Kayıt türü: ajan süreç grubu ya da motor (`motor.sh`) süreç grubu; ikisi aynı dizinde ayrı dosyada durur. */
export type KayitTuru = "ajan" | "motor" | "bekle";

export function kayitYolu(ev: string, isler: string, tur: KayitTuru = "ajan"): string {
  const ozet = createHash("sha256").update(ataylaGercekYol(isler)).digest("hex").slice(0, 16);
  return join(kayitDizini(ev), tur === "ajan" ? `${ozet}.json` : `${ozet}.${tur}.json`);
}

function psAlani(alan: "lstart" | "command", pid: number): string | null {
  try {
    const sonuc = cocukBekle("/bin/ps", ["-o", `${alan}=`, "-p", String(pid)], {
      timeout: 5000,
      env: { LC_ALL: "C", TZ: "UTC" }, // lstart yerel ayar ve saat dilimine bağlıdır; saklarken ve denetlerken aynı
    }, ["ignore", "pipe", "ignore"]);
    const c = sonuc.status === 0 ? sonuc.stdout.trim() : "";
    return c === "" ? null : c;
  } catch {
    return null;
  }
}

/** `ps -o lstart=`: süreç başlangıç zamanı (pgid yeniden kullanımını ayırt etmek için). */
export function baslangicOku(pid: number): string | null {
  return psAlani("lstart", pid);
}

export type PsBilgisi = { komut: string; baslangic: string };

function psOkuVarsayilan(pgid: number): PsBilgisi | null {
  const komut = psAlani("command", pgid);
  const baslangic = psAlani("lstart", pgid);
  return komut === null || baslangic === null ? null : { komut, baslangic };
}

function sembolikMi(yol: string): boolean {
  try {
    return lstatSync(yol).isSymbolicLink();
  } catch {
    return false;
  }
}

function dizinGuvenliTur(yol: string): boolean {
  try {
    const st = lstatSync(yol);
    return st.isDirectory() && !st.isSymbolicLink();
  } catch {
    return false;
  }
}

/** Kayıt dizini güvenli mi: gerçek dizin (sembolik bağ değil) ve bu kullanıcıya ait. */
function dizinGuvenli(dizin: string): boolean {
  try {
    const st = lstatSync(dizin);
    return st.isDirectory() && !st.isSymbolicLink() && (typeof process.getuid !== "function" || st.uid === process.getuid());
  } catch {
    return false;
  }
}

/** Atomik yazım (0600, dizin 0700). Sembolik bağlı dizin ya da dosya reddedilir (fırlatır). */
export function kayitYaz(o: { ev: string; isler: string; pgid: number; baslangic: string; tur?: KayitTuru }): void {
  const dizin = kayitDizini(o.ev);
  const dosya = kayitYolu(o.ev, o.isler, o.tur);
  // Sahip olduğumuz üst bileşenler de sembolik bağ olamaz (mkdir -p bağı izlerdi).
  const ustler = [join(o.ev, "Library"), join(o.ev, "Library", "Application Support")];
  const ustDenetle = (): void => {
    for (const u of ustler) if (varMi(u) && !dizinGuvenliTur(u)) throw new Error("kayıt dizini üst bileşeni güvenli değil");
  };
  ustDenetle();
  if (sembolikMi(dizin)) throw new Error("kayıt dizini sembolik bağ");
  mkdirSync(dizin, { recursive: true, mode: 0o700 });
  ustDenetle();
  if (!dizinGuvenli(dizin)) throw new Error("kayıt dizini güvenli değil");
  chmodSync(dizin, 0o700);
  const gecici = `${dosya}.${process.pid}.tmp`;
  rmSync(gecici, { force: true });
  const fd = openSync(gecici, "wx", 0o600);
  try {
    writeSync(fd, JSON.stringify({ pgid: o.pgid, baslangic: o.baslangic }));
  } finally {
    closeSync(fd);
  }
  renameSync(gecici, dosya);
}

/** Güvenli kayıt dizininde siler. pgid verilirse yalnız o gruba ait düz kayıt dosyasını siler. */
export function kayitSil(ev: string, isler: string, tur: KayitTuru = "ajan", pgid?: number): void {
  try {
    if (!dizinGuvenli(kayitDizini(ev))) return;
    const yol = kayitYolu(ev, isler, tur);
    if (pgid !== undefined) {
      const okuma = duzDosyaOku(yol);
      if (okuma.tur !== "dosya") return;
      const kayit = JSON.parse(okuma.bytes.toString("utf8")) as { pgid?: unknown } | null;
      if (kayit?.pgid !== pgid) return;
    }
    rmSync(yol, { force: true });
  } catch {
    /* silinemedi */
  }
}

/**
 * `ps -o command=` çıktısı sunucunun kendi `cliYolu` ikilisinin komut satırı mı: exec sonrası satır `<cliYolu> …`,
 * exec öncesi `/usr/bin/sandbox-exec -p <profil> <cliYolu> …` (profil `)` ile biter; ps satır sonunu `\012` gösterir).
 * Yürütülebilir yol tam eşleşir; argüman konumundaki ya da önek/sonek benzeri yollar eşleşmez.
 */
export function komutCliMi(komut: string, cliYolu: string): boolean {
  const k = komut.trim();
  const kacis = cliYolu.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`^${kacis}(?:\\s|$)`).test(k)) return true;
  const on = `${SANDBOX_EXEC} -p `;
  if (!k.startsWith(on)) return false;
  return new RegExp(`\\)(?:\\\\012|\\s)+${kacis}(?:\\s|$)`).test(k.slice(on.length));
}

/**
 * `ps -o command=` çıktısı `motor.sh`'in kendi komut satırı mı: `<motorSh> …` ya da `<bash|sh|zsh> <motorSh> …`
 * (shebang yorumlayıcısı ile). Yol tam eşleşir; argüman konumundaki ya da önek/sonek benzeri yollar eşleşmez.
 */
export function komutMotorMu(komut: string, motorSh: string): boolean {
  const kacis = motorSh.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^(?:(?:\\S*/)?(?:bash|sh|zsh)\\s+)?${kacis}(?:\\s|$)`).test(komut.trim());
}

/**
 * Önceki sunucu çökerse ya da zorla kapanırsa ajan (ya da `tur: "motor"` ile motor) süreç grubu yaşıyor olabilir. Kayıttan yalnız `pgid` ve başlangıç
 * zamanı okunur (kayıttan yol alınmaz): grup yaşıyorsa, `ps` komut satırı bu sunucunun kendi `cliYolu` ikilisiyse ve
 * kayıttaki başlangıç zamanı `ps -o lstart=` ile aynıysa SIGKILL gönderilir. Her kuşkuda öldürülmez; kayıt silinir.
 * En iyi çaba, hata fırlatmaz.
 */
export function artikAjaniTemizle(o: {
  ev: string;
  isler: string;
  /** Ajan kaydı için sunucunun kendi CLI ikilisi; `komutDogru` verilmezse komut bununla doğrulanır. */
  cliYolu?: string;
  tur?: KayitTuru;
  /** Süreç komut satırı beklenen ikili mi (varsayılan: `cliYolu` ikilisi). */
  komutDogru?: (komut: string) => boolean;
  yasiyor?: (pgid: number) => boolean;
  psOku?: (pgid: number) => PsBilgisi | null;
  oldur?: (pgid: number) => void;
  uyar?: (ileti: string) => void;
}): { oldurulen: number | null } {
  const uyar = o.uyar ?? ((m: string): void => console.warn(m));
  const yasiyor = o.yasiyor ?? grupYasiyor;
  const psOku = o.psOku ?? psOkuVarsayilan;
  const oldur =
    o.oldur ??
    ((pgid: number): void => {
      process.kill(-pgid, "SIGKILL");
    });
  let oldurulen: number | null = null;
  try {
    if (!dizinGuvenli(kayitDizini(o.ev))) return { oldurulen };
    const dosya = kayitYolu(o.ev, o.isler, o.tur);
    const komutDogru = o.komutDogru ?? ((komut: string): boolean => o.cliYolu !== undefined && komutCliMi(komut, o.cliYolu));
    try {
      if (!lstatSync(dosya).isFile()) throw new Error("düz dosya değil"); // sembolik bağ da buraya düşer
      const ham: unknown = JSON.parse(readFileSync(dosya, "utf8"));
      if (typeof ham === "object" && ham !== null && !Array.isArray(ham)) {
        const { pgid, baslangic } = ham as { pgid?: unknown; baslangic?: unknown };
        if (typeof pgid === "number" && Number.isSafeInteger(pgid) && pgid > 1 && typeof baslangic === "string" && baslangic !== "" && yasiyor(pgid)) {
          const ps = psOku(pgid);
          if (ps === null) {
            // Grup lideri yok ama grup yaşıyor: kimliği doğrulanamadığı için öldürülmez; kayıt korunur (sonraki açılışta yeniden denenir).
            uyar(`artık süreç grubu ${pgid} yaşıyor ama lideri okunamadı: öldürülmedi, kayıt korundu`);
            return { oldurulen };
          }
          if (ps.baslangic === baslangic && komutDogru(ps.komut)) {
            try {
              oldur(pgid);
              oldurulen = pgid;
            } catch {
              /* grup bu arada bitti ya da izin yok */
            }
          }
        }
      }
    } catch {
      /* dosya yok, bozuk ya da sembolik bağ */
    }
    rmSync(dosya, { force: true });
  } catch {
    /* silinemedi */
  }
  return { oldurulen };
}

/** `bekle` kaydının (öksüz `seslendir` grubu) kaydedilmiş pgid + başlangıcı; kayıt yok/bozuksa null. */
function bekleKaydiOku(ev: string, isler: string): { pgid: number; baslangic: string } | null {
  try {
    if (!dizinGuvenli(kayitDizini(ev))) return null;
    const dosya = kayitYolu(ev, isler, "bekle");
    if (!lstatSync(dosya).isFile()) return null;
    const ham: unknown = JSON.parse(readFileSync(dosya, "utf8"));
    if (typeof ham !== "object" || ham === null || Array.isArray(ham)) return null;
    const { pgid, baslangic } = ham as { pgid?: unknown; baslangic?: unknown };
    if (typeof pgid === "number" && Number.isSafeInteger(pgid) && pgid > 1 && typeof baslangic === "string" && baslangic !== "") return { pgid, baslangic };
  } catch {
    /* kayıt yok ya da bozuk */
  }
  return null;
}

export type BekleSecenekleri = {
  ev: string;
  isler: string;
  /** Süreç komut satırı beklenen `motor.sh` mi. */
  komutDogru: (komut: string) => boolean;
  yasiyor?: (pgid: number) => boolean;
  psOku?: (pgid: number) => PsBilgisi | null;
  oldur?: (pgid: number) => void;
  uyar?: (ileti: string) => void;
};

/** Açılışta: kayıttaki öksüz `seslendir` grubu yaşıyor ve kimliği doğrulanıyor mu (pgid + başlangıç zamanı + komut). */
export function oksuzSeslendirVarMi(o: BekleSecenekleri): boolean {
  const k = bekleKaydiOku(o.ev, o.isler);
  if (k === null) return false;
  if (!(o.yasiyor ?? grupYasiyor)(k.pgid)) return false;
  const ps = (o.psOku ?? psOkuVarsayilan)(k.pgid);
  // Lider ölmüş ama grup yaşıyor (ps okuyamıyor): kimliği doğrulanamaz ama sentez sürüyor olabilir: BEKLENİR (öldürülmez,
  // kayıt silinmez). Yalnız okunan başlangıç/komut uyuşmuyorsa grup bizim değildir.
  return ps === null || (ps.baslangic === k.baslangic && o.komutDogru(ps.komut));
}

/**
 * Öksüz `seslendir` grubunu en çok `sinirMs` bekler (ödenmiş sentez bitsin). Biterse kayıt silinir; süre dolarsa bugünkü
 * doğrulamalı öldürme (`artikAjaniTemizle`, tur "bekle") uygulanır. Sonuç: "yok" (bekleyen yoktu), "bitti" ya da "zaman_asimi".
 */
export async function oksuzSeslendirBitsin(
  o: BekleSecenekleri & { sinirMs?: number; aralikMs?: number; uyu?: (ms: number, sinyal?: AbortSignal) => Promise<void>; simdi?: () => number; sinyal?: AbortSignal },
): Promise<"yok" | "bitti" | "zaman_asimi"> {
  if (!oksuzSeslendirVarMi(o)) {
    kayitSil(o.ev, o.isler, "bekle"); // grup yok ya da doğrulanamadı: kayıt eskidir
    return "yok";
  }
  const pgid = bekleKaydiOku(o.ev, o.isler)!.pgid;
  const yasiyor = o.yasiyor ?? grupYasiyor;
  const simdi = o.simdi ?? Date.now;
  const uyu = o.uyu ?? ((ms: number) => new Promise<void>((coz) => setTimeout(coz, ms).unref?.()));
  const bitis = simdi() + (o.sinirMs ?? 200_000);
  const uyar = o.uyar ?? ((m: string): void => console.warn(m));
  uyar(`artık seslendir grubu ${pgid} yaşıyor: ödenmiş sentezin bitmesi bekleniyor`);
  while (yasiyor(pgid)) {
    if (o.sinyal?.aborted === true) return "zaman_asimi";
    if (simdi() >= bitis) {
      uyar(`artık seslendir grubu ${pgid} süre sınırında bitmedi: doğrulamalı öldürme`);
      artikAjaniTemizle({ ev: o.ev, isler: o.isler, tur: "bekle", komutDogru: o.komutDogru, yasiyor: o.yasiyor, psOku: o.psOku, oldur: o.oldur, uyar: o.uyar });
      return "zaman_asimi";
    }
    await uyu(o.aralikMs ?? 1000, o.sinyal);
  }
  kayitSil(o.ev, o.isler, "bekle");
  return "bitti";
}

const AJAN_EVI_GUVENSIZ = "ajan evi güvenli değil";

/**
 * Ajanın yazabildiği kök dizin güvenli mi: gerçek dizin (sembolik bağ değil), bu kullanıcıya ait, grup/diğer yazamaz ve
 * gerçek yolu `realpath(üst) + ad`. Yoksa 0700 ile oluşturulur (son bileşende sembolik bağ izlenmez: mkdir EEXIST verir);
 * hiçbir durumda chmod yapılmaz. Sorun varsa sabit iletili hata; hiçbir şey başlatılmaz.
 */
export function yazilabilirKokuDogrula(yol: string, olustur: boolean): void {
  const kotu = (): never => {
    throw new Error(AJAN_EVI_GUVENSIZ);
  };
  try {
    const ust = realpathSync(dirname(yol));
    if (olustur && !varMi(yol)) mkdirSync(yol, { mode: 0o700 });
    const st = lstatSync(yol);
    if (st.isSymbolicLink() || !st.isDirectory()) return kotu();
    if (typeof process.getuid === "function" && st.uid !== process.getuid()) return kotu();
    if ((st.mode & 0o022) !== 0) return kotu();
    if (realpathSync(yol) !== join(ust, basename(yol))) return kotu();
  } catch (h) {
    if (h instanceof Error && h.message === AJAN_EVI_GUVENSIZ) throw h;
    kotu();
  }
}

function varMi(yol: string): boolean {
  try {
    lstatSync(yol);
    return true;
  } catch {
    return false;
  }
}

function dizinMi(yol: string): boolean {
  try {
    return statSync(yol).isDirectory();
  } catch {
    return false;
  }
}

/** CLI `--resume` yalnız UUID oturum kimliği ya da başlık kabul eder; sahte kipten kalan `sahte-<aşama>` gibi değerler bu denetimden geçmez. */
export const gecerliOturumKimligiMi = (o: string): boolean => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(o);

export class GercekAjan implements Ajan {
  constructor(private readonly b: GercekAjanBagimliliklari) {}

  async calistir<T>(i: AjanIstegi<T>): Promise<AjanSonucu<T>> {
    const b = this.b;
    if (i.sinyal.aborted) throw iptalHatasi();
    // UUID olmayan kayıtlı kimlik (örn. eski sahte kipten kalan `sahte-konu`) CLI'ya hiç gitmez: akışlar kimliği boşaltıp bir kez oturumsuz dener.
    if (i.oturum !== null && !gecerliOturumKimligiMi(i.oturum)) throw new AjanOturumYokHatasi();
    let istem: string;
    try {
      istem = readFileSync(join(b.istemDizini, `${i.asama}.md`), "utf8");
    } catch {
      throw new Error(`istem okunamadı: ${i.asama}`);
    }
    const model = b.modeller.coz(i.asama);
    const sinir = b.sinirlar[i.asama];
    const ev = b.ev ?? os.homedir();
    // Profil kurulmadan önce: ajan evi ve yapılandırma dizini planted bağ/yabancı sahip/yazılabilir dizin olamaz.
    mkdirSync(dirname(b.ajanEvi), { recursive: true });
    yazilabilirKokuDogrula(b.ajanEvi, true);
    yazilabilirKokuDogrula(join(b.ajanEvi, "claude"), true);

    const kok = mkdtempSync(join(b.geciciKok ?? os.tmpdir(), "shorts-ajan-"));
    const pgidler: number[] = [];
    let zamanlayici: NodeJS.Timeout | undefined;
    let iptalDinleyici: (() => void) | undefined;
    const ac = new AbortController();
    let sureDoldu = false;
    try {
      const cwd = join(kok, "cwd");
      const tmp = join(kok, "tmp");
      mkdirSync(cwd, { recursive: true });
      mkdirSync(tmp, { recursive: true });

      const profil = profilUret({
        ev, cwd, tmp, ajanEvi: b.ajanEvi, okunur: i.okunur, yazilir: [], yazmaYasak: [join(b.ajanEvi, "claude")], korunanKokler: [...b.korunanKokler, kayitDizini(ev)],
        calistirilabilir: [b.cliYolu, ...CLI_EK_CALISTIRILABILIR, ...(b.ekCalistirilabilir ?? [])],
      });
      const temelOrtam = ajanOrtami({ ev: b.ajanEvi, tmp, yapilandirma: join(b.ajanEvi, "claude"), jeton: b.jeton, kullanici: os.userInfo().username });

      const araclar = ASAMA_ARACLARI[i.asama];
      const gercekOkunur = i.okunur.map(ataylaGercekYol);
      const gercekCwd = ataylaGercekYol(cwd);
      const RET = { hookSpecificOutput: { hookEventName: "PreToolUse" as const, permissionDecision: "deny" as const, permissionDecisionReason: RET_NEDENI } };
      const olayGonder = (m: string): void => {
        try {
          i.olay(m);
        } catch {
          /* olay günlüğü kancayı düşüremez */
        }
      };
      const kanca: HookCallback = async (girdi) => {
        try {
          if (girdi.hook_event_name !== "PreToolUse") return RET;
          const k = await aracKarari({ araclar, okunur: gercekOkunur, cwd: gercekCwd }, girdi.tool_name, girdi.tool_input);
          if (k.izin) return {};
          olayGonder("ajan izin dışı bir yolu denedi");
          return RET;
        } catch {
          olayGonder("ajan izin dışı bir yolu denedi");
          return RET;
        }
      };

      // StructuredOutput bir araç çağrısıdır. CLI üst düzey nesne ister.
      const sema = i.sema;
      const diziSemasi = i.sema instanceof z.ZodArray ? z.strictObject({ sonuc: sema }) : null;
      let sonStderr = "";
      const options: Options = {
        abortController: ac,
        additionalDirectories: gercekOkunur.filter(dizinMi),
        allowedTools: [...araclar],
        cwd,
        disallowedTools: TUM_ARACLAR.filter((a) => !araclar.includes(a)),
        tools: [...araclar],
        env: temelOrtam,
        maxTurns: sinir.azami_tur,
        maxBudgetUsd: sinir.butce_usd,
        mcpServers: {},
        strictMcpConfig: true,
        model,
        outputFormat: { type: "json_schema", schema: ciktiSemasi(diziSemasi ?? i.sema) },
        pathToClaudeCodeExecutable: b.cliYolu,
        permissionMode: "dontAsk",
        settingSources: [],
        // snapshot:false — SDK varsayılanı istemi oturumun ilk isteğinde kaydeder ve resume'da farklı istemi yok sayar;
        // başka aşamanın oturumunu sürdüren aşamalar kendi istemini ancak böyle alır.
        systemPrompt: { type: "custom", prompt: istem, snapshot: false },
        ...(i.oturum !== null ? { resume: i.oturum } : {}),
        hooks: { PreToolUse: [{ hooks: [kanca], onFailure: "block" }] },
        stderr: (d: string) => {
          // Yalnız bellekte son 4 KiB; hiçbir yere yazılmaz ve iletiye girmez.
          sonStderr = (sonStderr + d).slice(-4096);
        },
        spawnClaudeCodeProcess: (o) => {
          if (o.command !== b.cliYolu) throw new Error("ajan komutu beklenmedik");
          ortamiDenetle(Object.fromEntries(Object.entries(o.env).filter((e): e is [string, string] => e[1] !== undefined)));
          const surec = kumHavuzundaBaslat(profil, b.cliYolu, o.args, { cwd, env: sdkOrtaminiSuz(o.env, temelOrtam) });
          if (surec.pid !== undefined) {
            pgidler.push(surec.pid);
            try {
              // Sunucu çökerse bir sonraki açılış bu kayıttan artık grubu bulur (artikAjaniTemizle). Kayıt ajanın
              // yazabildiği ajan evinde DEĞİL, ayrı bir dizinde tutulur; başlangıç zamanı pgid yeniden kullanımını ayırır.
              const baslangic = (b.baslangicOku ?? baslangicOku)(surec.pid);
              if (baslangic !== null) kayitYaz({ ev, isler: b.isler, pgid: surec.pid, baslangic });
            } catch {
              /* kayıt yazılamadı; çalışma etkilenmez */
            }
          }
          return surec;
        },
      };

      zamanlayici = setTimeout(() => {
        sureDoldu = true;
        ac.abort();
      }, sinir.sure_sn * 1000);
      iptalDinleyici = () => ac.abort();
      i.sinyal.addEventListener("abort", iptalDinleyici, { once: true });
      if (i.sinyal.aborted) ac.abort();

      const sorgu = b.sorgu ?? (query as unknown as Sorgu);
      let sonSonuc: SDKResultMessage | undefined;
      let donguHatasi = false;
      let oturumYok = false;
      try {
        for await (const m of sorgu({ prompt: JSON.stringify({ okunur: i.okunur, girdi: i.girdi }), options })) {
          if (m.type === "assistant") {
            for (const blok of m.message.content as { type: string; name?: string }[]) {
              if (blok.type === "tool_use") {
                olayGonder("ajan aracı: " + (blok.name !== undefined && (araclar.includes(blok.name) || blok.name === YAPILANDIRILMIS_CIKTI_ARACI) ? blok.name : "?"));
              }
            }
          } else if (m.type === "result") {
            sonSonuc = m;
          }
        }
      } catch (h) {
        donguHatasi = true;
        // Yalnız denetlenir; metin hiçbir yere aktarılmaz.
        oturumYok = h instanceof Error && oturumYokMu(h.message);
      }
      if (i.sinyal.aborted) throw iptalHatasi();
      if (sureDoldu) throw new AjanSinirHatasi(i.asama, "sure");
      if (donguHatasi && i.oturum !== null && (oturumYok || oturumYokMu(sonStderr))) throw new AjanOturumYokHatasi();
      if (donguHatasi) throw new AjanCiktiHatasi(i.asama, "ajan süreci beklenmedik biçimde bitti");
      if (diziSemasi !== null) {
        const { cikti, oturum } = sonucuCevir(i.asama, sonSonuc, diziSemasi, false, i.oturum !== null);
        return { cikti: cikti.sonuc, oturum };
      }
      return sonucuCevir(i.asama, sonSonuc, i.sema, false, i.oturum !== null);
    } finally {
      if (zamanlayici !== undefined) clearTimeout(zamanlayici);
      if (iptalDinleyici !== undefined) i.sinyal.removeEventListener("abort", iptalDinleyici);
      ac.abort();
      let kacti = false;
      try {
        for (const pgid of pgidler) {
          const bos = await (b.sonlandir ?? ((p: number) => grubuSonlandir(p, b.sonlandirma)))(pgid);
          if (!bos) kacti = true;
        }
      } catch {
        kacti = true;
      }
      // Sıra (Global Constraint): abort → grup sonlandırma → boşalmadıysa kilitle → koşu dizini silinir.
      if (kacti) b.kilitle("ajan süreci sonlanmadı");
      else if (pgidler.length > 0) {
        kayitSil(ev, b.isler);
      }
      try {
        rmSync(kok, { recursive: true, force: true });
      } catch {
        /* geçici dizin silinemedi; asıl sonucu ezmez */
      }
      if (kacti) {
        // eslint-disable-next-line no-unsafe-finally
        throw new AjanKactiHatasi();
      }
    }
  }
}
