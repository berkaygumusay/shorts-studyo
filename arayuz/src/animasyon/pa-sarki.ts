import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { Reddedildi } from "../hatalar.js";
import type { AracOrtami } from "./araclar.js";

const SesTuru = z.enum(["mp3", "m4a", "aac", "wav", "flac"]);
const AZAMI_BOYUT = 300 * 1024 * 1024;

export const PaSarki = z.object({
  ad: z.string().min(1), tur: SesTuru, boyut_bayt: z.int().nonnegative().max(AZAMI_BOYUT),
  sure_sn: z.number().min(30).max(900), ornekleme_hz: z.int().positive(), kanal_sayisi: z.int().positive(),
});
export type PaSarki = z.infer<typeof PaSarki>;
export const PaSarkiGirdisi = z.strictObject({ yol: z.string() });
export const sarkiHatasi = (neden: string) => new Reddedildi(neden, "sarki_gecersiz");

function ayniDosya(a: fs.Stats, b: fs.Stats): boolean {
  return a.dev === b.dev && a.ino === b.ino;
}

export async function secilenSarkiyiKopyala(yol: string, hazirlik: string) {
  if (!path.isAbsolute(yol) || yol.includes("\0")) throw sarkiHatasi("şarkı yolu mutlak ve geçerli olmalı");
  const st = fs.lstatSync(yol, { throwIfNoEntry: false });
  if (st === undefined) throw sarkiHatasi("şarkı dosyası bulunamadı");
  if (st.isSymbolicLink()) throw sarkiHatasi("şarkı sembolik bağ olamaz");
  if (!st.isFile()) throw sarkiHatasi("şarkı düzenli dosya olmalı");
  if (st.nlink !== 1) throw sarkiHatasi("şarkı sert bağ olamaz");

  const tur = SesTuru.safeParse(path.extname(yol).slice(1)).data;
  if (tur === undefined) throw sarkiHatasi("şarkı uzantısı mp3, m4a, aac, wav veya flac olmalı");
  if (st.size > AZAMI_BOYUT) throw sarkiHatasi("şarkı boyutu en çok 300 MB olmalı");

  const hedef = path.join(hazirlik, `song.${tur}`);
  // Yol doğrulamadan sonra değişebilir. Klon/kopya yalnız açık tanıtıcıdan yapılır.
  const fd = fs.openSync(yol, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const acik = fs.fstatSync(fd);
    if (!acik.isFile() || acik.nlink !== 1 || !ayniDosya(st, acik) || acik.size !== st.size) {
      throw sarkiHatasi("şarkı dosyası doğrulama sırasında değişti");
    }
    await fs.promises.copyFile(`/dev/fd/${fd}`, hedef, fs.constants.COPYFILE_FICLONE | fs.constants.COPYFILE_EXCL);
    const son = fs.fstatSync(fd);
    if (son.nlink !== 1 || son.size !== acik.size || son.mtimeMs !== acik.mtimeMs || son.ctimeMs !== acik.ctimeMs
        || fs.statSync(hedef).size !== acik.size) throw sarkiHatasi("şarkı dosyası kopyalama sırasında değişti");
    return { hedef, ad: path.basename(yol), tur, boyut_bayt: acik.size };
  } finally {
    fs.closeSync(fd);
  }
}

const Probe = z.object({
  streams: z.array(z.object({
    codec_type: z.string(), sample_rate: z.string().optional(), channels: z.number().optional(), duration: z.string().optional(),
  })),
  format: z.object({ duration: z.string().optional() }).optional(),
});
const PozitifTamSayi = z.int().positive();

export async function sarkiyiYokla(b: AracOrtami, dosya: Awaited<ReturnType<typeof secilenSarkiyiKopyala>>): Promise<PaSarki> {
  const { hedef, ...meta } = dosya;
  let sonuc: z.infer<typeof Probe> | undefined;
  try {
    const { out, kod } = await b.calistirici("ffprobe", [
      "-v", "error", "-protocol_whitelist", "file", "-format_whitelist", "mp3,mov,aac,wav,flac",
      "-show_entries", "stream=codec_type,sample_rate,channels,duration:format=duration", "-of", "json", "-i", hedef,
    ], { cwd: b.depo, env: b.ortam, sinyal: AbortSignal.timeout(30_000), iptaldeGrubuKapat: true });
    if (kod === 0) sonuc = Probe.safeParse(JSON.parse(out)).data;
  } catch {
    // Seçilen dosyanın yolu veya ffprobe'un ham çıktısı API'ye taşınmaz.
  }
  if (sonuc === undefined) throw sarkiHatasi("şarkı ffprobe ile okunamadı");
  const iz = sonuc.streams.find((stream) => stream.codec_type === "audio");
  if (iz === undefined) throw sarkiHatasi("dosyada ses izi yok");
  const sure = (deger: unknown) => typeof deger === "number" || typeof deger === "string" ? Number(deger) : NaN;
  const formatSuresi = sure(sonuc.format?.duration);
  const sure_sn = Number.isFinite(formatSuresi) ? formatSuresi : sure(iz.duration);
  if (!Number.isFinite(sure_sn) || sure_sn < 30 || sure_sn > 900) throw sarkiHatasi("şarkı süresi 30–900 saniye olmalı");
  const ornekleme_hz = PozitifTamSayi.safeParse(Number(iz.sample_rate)).data;
  const kanal_sayisi = PozitifTamSayi.safeParse(iz.channels).data;
  if (ornekleme_hz === undefined || kanal_sayisi === undefined) throw sarkiHatasi("şarkının örnekleme hızı veya kanal sayısı okunamadı");
  return { ...meta, sure_sn, ornekleme_hz, kanal_sayisi };
}
