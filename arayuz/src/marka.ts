import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { duzDosyaOku } from "./duz-dosya.js";
import { Reddedildi } from "./hatalar.js";
import type { Motor } from "./motor.js";
import { YAZ_ONEKI, type Sira } from "./sira.js";
import { depoAyariOku, HexRenk, stilKimliginiDogrula } from "./stiller.js";
import { SFX_KIMLIK_DESENI, SfxDuzeyi, type IsKaydi } from "./tipler.js";

const VARSAYILAN_SFX = { kimlik: null, db: -18 } as const;
const MarkaSemasi = z.strictObject({
  stil: z.string().nullable(),
  vurgu: HexRenk.nullable(),
  acilis: z.string().nullable(),
  not: z.string().max(500),
  sfx: z.strictObject({ kimlik: z.string().nullable(), db: SfxDuzeyi }),
});
const MarkaKaydi = MarkaSemasi.extend({ sfx: MarkaSemasi.shape.sfx.default(VARSAYILAN_SFX) });
export const MarkaGirdisi = MarkaSemasi.partial();
export type MarkaDurumu = z.infer<typeof MarkaSemasi>;

const VARSAYILAN: MarkaDurumu = { stil: null, vurgu: null, acilis: null, not: "", sfx: VARSAYILAN_SFX };
const AcilisAyari = z.object({ kurgu: z.object({ kaliplar: z.object({ acilis: z.array(z.object({ kimlik: z.string() })) }) }) });

export function etkinSfx(is: IsKaydi["sfx_secim"], marka: MarkaDurumu | undefined): MarkaDurumu["sfx"] {
  return is === undefined ? (marka?.sfx ?? VARSAYILAN_SFX) : { kimlik: is.kimlik, db: is.db ?? VARSAYILAN_SFX.db };
}

export async function sfxKimliginiDogrula(motor: Pick<Motor, "muzikListe">, kimlik: string): Promise<void> {
  if (!SFX_KIMLIK_DESENI.test(kimlik) || !(await motor.muzikListe()).ogeler.some((o) => o.kimlik === kimlik && o.tur === "sfx")) {
    throw new Reddedildi("seçilebilir SFX bulunamadı");
  }
}

/** Koşu sürerken tercih bellekte görünür; diske yazım sıranın içinden yapılır. */
export class Marka {
  private deger: MarkaDurumu;
  private bekliyor = false;
  private readonly yol: string;

  constructor(private readonly o: { isler: string; depo: string; sira: Pick<Sira, "calisan" | "ekle"> }) {
    this.yol = path.join(o.isler, ".arayuz-marka.json");
    this.deger = this.oku();
  }

  durum(): MarkaDurumu {
    return { ...this.deger, sfx: { ...this.deger.sfx } };
  }

  ayarla(girdi: z.infer<typeof MarkaGirdisi>): MarkaDurumu {
    stilKimliginiDogrula(this.o.depo, girdi.stil);
    if (girdi.acilis != null) {
      const ayar = AcilisAyari.safeParse(depoAyariOku(this.o.depo));
      if (!ayar.success || !ayar.data.kurgu.kaliplar.acilis.some((a) => a.kimlik === girdi.acilis)) throw new Reddedildi("bilinmeyen açılış kalıbı");
    }
    this.deger = { ...this.deger, ...girdi };
    if (this.o.sira.calisan() === null) {
      this.yaz();
    } else if (!this.bekliyor) {
      this.bekliyor = true;
      void this.o.sira.ekle(YAZ_ONEKI + "marka", async () => {
        this.bekliyor = false;
        this.yaz();
      }).catch(() => { this.bekliyor = false; });
    }
    return this.durum();
  }

  private oku(): MarkaDurumu {
    const r = duzDosyaOku(this.yol, undefined, 64 * 1024);
    if (r.tur === "dosya" && r.kesik !== true) {
      try {
        const s = MarkaKaydi.safeParse(JSON.parse(r.bytes.toString("utf8")));
        if (s.success) return s.data;
      } catch {
        /* okunamayan kayıt için varsayılanlara dön */
      }
    }
    return { ...VARSAYILAN };
  }

  private yaz(): void {
    const gecici = `${this.yol}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.mkdirSync(this.o.isler, { recursive: true });
      fs.writeFileSync(gecici, JSON.stringify(this.deger), { flag: "wx" });
      fs.renameSync(gecici, this.yol);
    } catch {
      try {
        fs.rmSync(gecici, { force: true });
      } catch {
        /* yazım hatasında güncel tercih bellekte kalır */
      }
    }
  }
}
