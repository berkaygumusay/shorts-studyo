import os from "node:os";
import type { Calistirici } from "./motor.js";
import type { KonuCiktisi } from "./semalar.js";
import { VideoSemasi, type DogrulamaKaydi, type Konu, type Oyun, type TaramaSatiri, type Video } from "./tipler.js";

/** Kaynağın verdiği video: yt-dlp'nin açıklaması (en çok 1500 karakter) yalnız kara liste işareti için taşınır, kayda girmez. */
export type KaynakVideo = Video & { aciklama?: string };

export type VideoKaynagi = (idler: string[]) => Promise<Record<string, KaynakVideo>>;

const ACIKLAMA_AZAMI = 1500;

const KIMLIK_DESENI = /^[A-Za-z0-9_-]{11}$/;

/**
 * Taramada kanal kimliğiyle bulunan videoyu oradan verir; diğerleri için yt-dlp'ye sorar.
 * Süreçler sırayla çalışır; çıkış ≠ 0, bozuk çıktı ya da başka kimlik dönmesi = o kimlik sonuçta yok.
 */
export function ytDlpKaynagi(c: Calistirici, env: Record<string, string>, taramaVideolari: Record<string, Video>): VideoKaynagi {
  return async (idler) => {
    const sonuc: Record<string, KaynakVideo> = {};
    let tarama = 0;
    let sorulan = 0;
    let basarisiz = 0;
    for (const id of new Set(idler)) {
      const taramada = taramaVideolari[id];
      if (taramada !== undefined && taramada.id === id && taramada.kanal_kimligi !== null && taramada.kanal_kimligi !== "") {
        sonuc[id] = taramada;
        tarama++;
        continue;
      }
      if (!KIMLIK_DESENI.test(id)) continue;
      sorulan++;
      const r = await c("yt-dlp", ["-j", "--skip-download", "--no-warnings", `https://www.youtube.com/watch?v=${id}`], {
        cwd: os.tmpdir(),
        env,
      });
      if (r.kod !== 0) {
        basarisiz++;
        continue;
      }
      try {
        const j = JSON.parse(r.out.split("\n")[0] ?? "") as Record<string, unknown>;
        const v = VideoSemasi.safeParse({
          id: j.id,
          url: j.webpage_url,
          baslik: j.title,
          kanal: j.channel ?? "",
          kanal_kimligi: j.channel_id ?? null,
          sure: j.duration ?? null,
        });
        if (v.success && v.data.id === id) {
          const aciklama = typeof j.description === "string" ? j.description.slice(0, ACIKLAMA_AZAMI) : "";
          sonuc[id] = aciklama !== "" ? { ...v.data, aciklama } : v.data;
        }
      } catch {
        /* bozuk çıktı: kimlik yok sayılır */
      }
    }
    if (sorulan >= 2 && basarisiz === sorulan && tarama === 0) throw new Error("video bilgisi alınamadı: ağ ya da yt-dlp hatası");
    return sonuc;
  };
}

function kacir(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// bin/tara.py ile aynı: küçük harf, sözcük sınırıyla. Spoiler sözcükleri yalnız BAŞLIKTA ("credits" vb. açıklamalarda
// genel geçer); çıplaklık + şüphe sözcükleri başlık + açıklamanın ilk 1500 karakterinde. Taramadaki videonun açıklaması
// yoktur (tarama zaten kendi işaretini taşır); yalnız yt-dlp ile sorulan videolarda açıklama vardır.
function karaListeIsaretleri(baslik: string, aciklama: string, karaListe: Record<string, string[]>): string[] {
  const b = baslik.toLowerCase();
  const metin = `${baslik} ${aciklama.slice(0, ACIKLAMA_AZAMI)}`.toLowerCase();
  const bulunan = new Set<string>();
  for (const kategori of ["spoiler", "ciplak", "supheli"]) {
    const hedef = kategori === "spoiler" ? b : metin;
    for (const e of karaListe[kategori] ?? []) {
      if (new RegExp(`\\b${kacir(e.toLowerCase())}\\b`, "u").test(hedef)) bulunan.add(e);
    }
  }
  return [...bulunan];
}

type Girdi = {
  oyun: Oyun;
  tur: string;
  cikti: KonuCiktisi;
  kaynak: VideoKaynagi;
  kimlik: (baslik: string) => Promise<string>;
  azamiSure: number;
  karaListe: Record<string, string[]>;
  /** kuyruğun dogrulama.json içeriği (id -> kayıt); dosya yoksa {}. */
  mevcut: Record<string, { durum: string }>;
};

export type AdaySonucu = {
  satirlar: TaramaSatiri[];
  ekKaynak: Record<string, string[]>;
  reddedilen: { baslik: string; neden: string }[];
  /** konu dizini (cikti.konular) -> aday kimliği; yalnız satır üreten konular. */
  kimlikler: Record<number, string>;
  /** atılan videoların nedenleri (kayıt/günlük için). */
  notlar: string[];
};

export async function adaylariKur(g: Girdi): Promise<AdaySonucu> {
  const istenen = [...new Set(g.cikti.konular.flatMap((k) => k.video_idler))];
  const bulunan = await g.kaynak(istenen);

  const satirlar: TaramaSatiri[] = [];
  const ekKaynak: Record<string, string[]> = {};
  const reddedilen: { baslik: string; neden: string }[] = [];
  const kimlikler: Record<number, string> = {};
  const notlar: string[] = [];
  const kullanilan = new Set<string>();

  for (const [sira, konu] of g.cikti.konular.entries()) {
    const nedenler: string[] = [];
    const videolar: Video[] = [];
    const aciklamalar: string[] = [];
    const kanallar = new Set<string>();
    for (const id of new Set(konu.video_idler)) {
      const x = bulunan[id];
      if (x === undefined) {
        nedenler.push(`bulunamadı ya da erişilemedi: ${id}`);
        continue;
      }
      if (x.sure === null) {
        nedenler.push(`süre bilinmiyor: ${id}`);
        continue;
      }
      if (x.sure > g.azamiSure) {
        nedenler.push(`çok uzun (${x.sure} sn): ${id}`);
        continue;
      }
      if (x.kanal_kimligi === null) {
        nedenler.push(`kanal kimliği yok: ${id}`);
        continue;
      }
      if (kanallar.has(x.kanal_kimligi)) {
        nedenler.push(`aynı kanaldan ikinci video: ${id}`);
        continue;
      }
      kanallar.add(x.kanal_kimligi);
      const { aciklama, ...video } = x; // açıklama kayda girmez
      videolar.push(video);
      aciklamalar.push(aciklama ?? "");
    }
    for (const n of nedenler) notlar.push(`${konu.baslik}: ${n}`);
    if (videolar.length === 0) {
      reddedilen.push({ baslik: konu.baslik, neden: `hiç geçerli video kalmadı (${nedenler.join("; ")})` });
      continue;
    }

    const isaret = new Set<string>(videolar.flatMap((x, i) => karaListeIsaretleri(x.baslik, aciklamalar[i] ?? "", g.karaListe)));
    if (konu.surprizbozan) isaret.add("spoiler");

    let taban: string;
    try {
      taban = await g.kimlik(konu.baslik);
    } catch {
      reddedilen.push({ baslik: konu.baslik, neden: "kimlik üretilemedi" });
      continue;
    }
    if (g.mevcut[taban]?.durum === "onaylandi") {
      reddedilen.push({ baslik: konu.baslik, neden: `bu konu daha önce onaylandı (${taban})` });
      continue;
    }
    let id = taban;
    for (let n = 2; kullanilan.has(id) || g.mevcut[id]?.durum === "onaylandi"; n++) id = `${taban}-${n}`;
    kullanilan.add(id);

    satirlar.push({
      id,
      ornek_baslik: konu.baslik,
      videolar,
      makine_puani: 0,
      kara_liste_isareti: [...isaret].sort(),
      oyun: g.oyun,
      tur: g.tur,
    });
    kimlikler[sira] = id;
    if (konu.ek_kaynaklar.length > 0) ekKaynak[id] = [...konu.ek_kaynaklar];
  }
  return { satirlar, ekKaynak, reddedilen, kimlikler, notlar };
}

/** Kartlar: tıklanabilirlik yalnız dogrula kaydının değeridir. Satırı olmayan konu kart almaz. */
export function kartlariKur(
  satirlar: TaramaSatiri[],
  dogrulama: DogrulamaKaydi[],
  cikti: KonuCiktisi,
  kimlikler: Record<number, string>,
): Konu[] {
  const kayit = new Map(dogrulama.map((d) => [d.id, d]));
  const satirIdleri = new Set(satirlar.map((s) => s.id));
  const kartlar: Konu[] = [];
  for (const [sira, konu] of cikti.konular.entries()) {
    const id = kimlikler[sira];
    if (id === undefined || !satirIdleri.has(id)) continue;
    const d = kayit.get(id);
    if (d === undefined) continue;
    const satir = satirlar.find((x) => x.id === id);
    const ayni =
      satir !== undefined &&
      satir.videolar.length === d.videolar.length &&
      new Set(satir.videolar.map((x) => x.id)).size === new Set([...satir.videolar, ...d.videolar].map((x) => x.id)).size;
    const tiklanabilir = d.tiklanabilir && d.durum === "hazir" && ayni;
    let neden: string | null = null;
    if (!tiklanabilir) {
      if (!ayni) neden = "doğrulanamadı";
      else if (d.kara_liste_isareti.length > 0) neden = `kara liste: ${d.kara_liste_isareti.join(", ")}`;
      else if (d.video_kaynak < 2) neden = "tek kaynak";
      else neden = "doğrulanamadı";
    }
    kartlar.push({
      aday: id,
      baslik: konu.baslik,
      aciklama: konu.aciklama,
      videolar: d.videolar,
      ek_kaynaklar: konu.ek_kaynaklar,
      video_kaynak: d.video_kaynak,
      tiklanabilir,
      neden_tiklanamaz: neden,
      surprizbozan: konu.surprizbozan,
      onerilen: konu.onerilen,
    });
  }
  return kartlar;
}
