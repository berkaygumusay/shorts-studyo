import { spawnSync } from "node:child_process";
import { YoutubeHatasi } from "./hata.js";

const SERVIS = "shorts-studyo.youtube";
const SECURITY = "/usr/bin/security";
const ZAMAN_ASIMI = 10_000;
const SATIR_AZAMI = 4095;
type Hesap = "istemci" | `kanal:${string}`;

export interface AnahtarZinciri {
  oku(hesap: Hesap): string | null;
  yaz(hesap: Hesap, deger: string): void;
  sil(hesap: Hesap): void;
}

const sahteDepolar = new WeakMap<NodeJS.ProcessEnv, Map<Hesap, string>>();

export function youtubeTestKipi(env: NodeJS.ProcessEnv): boolean {
  return env.ARAYUZ_TEST === "1" || process.env.ARAYUZ_TEST === "1";
}

export function anahtarZinciri(env: NodeJS.ProcessEnv): AnahtarZinciri {
  if (youtubeTestKipi(env) || env.ANAHTAR_ZINCIRI === "bellek") {
    const depo = sahteDepolar.get(env) ?? new Map<Hesap, string>();
    sahteDepolar.set(env, depo);
    return {
      oku: (hesap) => depo.get(hesap) ?? null,
      yaz: (hesap, deger) => { depo.set(hesap, deger); },
      sil: (hesap) => { depo.delete(hesap); },
    };
  }
  return new MacAnahtarZinciri();
}

class MacAnahtarZinciri implements AnahtarZinciri {
  oku(hesap: Hesap): string | null {
    const kodlu = this.calistir("find-generic-password", hesap, ["-w"]);
    return kodlu === null ? null : Buffer.from(kodlu, "base64url").toString("utf8");
  }

  yaz(hesap: Hesap, deger: string): void {
    this.hesabiDogrula(hesap);
    // Tek sözcüklü kodlama security -i ayrıştırıcısına satır sonu, tırnak veya komut vermez.
    const kodlu = Buffer.from(deger, "utf8").toString("base64url");
    const komut = `add-generic-password -U -s ${SERVIS} -a ${hesap} -w ${kodlu}\n`;
    if (komut.length > SATIR_AZAMI) throw new YoutubeHatasi("anahtar_zinciri");
    const sonuc = spawnSync(SECURITY, ["-i"], {
      input: komut,
      stdio: ["pipe", "ignore", "ignore"],
      timeout: ZAMAN_ASIMI,
    });
    // Etkileşimli kip, tek komut başarısız olduğunda da başarılı süreç çıkışı verebilir.
    if (sonuc.error || sonuc.status !== 0 || this.oku(hesap) !== deger) throw new YoutubeHatasi("anahtar_zinciri");
  }

  sil(hesap: Hesap): void {
    this.calistir("delete-generic-password", hesap);
  }

  private hesabiDogrula(hesap: Hesap): void {
    if (!/^(?:istemci|kanal:[A-Za-z0-9_-]{1,64})$/.test(hesap)) throw new YoutubeHatasi("anahtar_zinciri");
  }

  private calistir(komut: string, hesap: Hesap, ek: string[] = []): string | null {
    this.hesabiDogrula(hesap);
    const sonuc = spawnSync(SECURITY, [komut, "-s", SERVIS, "-a", hesap, ...ek], {
      encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: ZAMAN_ASIMI,
    });
    if (sonuc.status === 44) return null; // errSecItemNotFound (-25300), süreç çıkışının düşük baytı.
    if (sonuc.error || sonuc.status !== 0) throw new YoutubeHatasi("anahtar_zinciri");
    return sonuc.stdout.trim();
  }
}
