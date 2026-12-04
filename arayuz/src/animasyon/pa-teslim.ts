import { z } from "zod";
import { aracIletisi, bolumBaytlari, bolumJsonOku } from "./araclar.js";
import { bagimsizKaynakSayisi, kaynakAlani } from "./kaynaklar.js";
import { GorunenMetin, type PaAnlatim, type PaDogrulama, type PaOlgular, type PaYayin } from "./pa-semalar.js";

export const PA_KONTROLLER = "review/kontroller.json";
export const PA_FINAL = "publish/final.mp4";
export const PA_KAPAK = "publish/cover.jpg";
export const PA_CONTACT = "review/contact.jpg";
export const PA_CAPTION = "publish/caption.md";
export const PA_ALT_METIN = "publish/alt_text.txt";
export const PA_PAKET = "publish/paket.json";
export const PA_ONIZLEME = "preview/sync_preview.mp4";

const ADLAR = ["check", "beatcheck", "factlint", "motioncheck", "voicecheck", "teslimcheck"] as const;
const Kontrol = z.strictObject({
  ad: z.enum(ADLAR),
  durum: z.enum(["gecti", "kaldi", "uyari", "kosmadi"]),
  ileti: z.string(),
});
export type PaKontrol = z.infer<typeof Kontrol>;

export function paKontroller(ep: string): PaKontrol[] {
  const kayit = z.array(Kontrol).safeParse(bolumJsonOku(ep, PA_KONTROLLER)).data ?? [];
  return ADLAR.map((ad) => kayit.find((kontrol) => kontrol.ad === ad) ?? { ad, durum: "kosmadi", ileti: "" });
}

export function kontrolSatirlari(out: string): PaKontrol[] {
  const kontroller = [];
  for (const [, ad, durum, ozet] of out.matchAll(/^PA_KONTROL (\w+) (gecti|kaldi|uyari) (.*)$/gmu)) {
    const kontrol = Kontrol.safeParse({ ad, durum, ileti: aracIletisi(ozet ?? "") }).data;
    if (kontrol !== undefined) kontroller.push(kontrol);
  }
  return kontroller;
}

export const PaPaket = z.strictObject({
  platformlar: z.strictObject({ instagram: z.literal("final.mp4") }),
  kapak: z.literal("cover.jpg"),
  caption: z.literal("caption.md"),
  alt_text: z.literal("alt_text.txt"),
  yayin_no: z.int().min(1).max(999),
});

export function paPaketOku(ep: string, yayinNo: number | null, eski: boolean) {
  const paket = PaPaket.safeParse(bolumJsonOku(ep, PA_PAKET)).data;
  const caption = bolumBaytlari(ep, PA_CAPTION)?.toString("utf8");
  const alt_text = bolumBaytlari(ep, PA_ALT_METIN)?.toString("utf8").trimEnd();
  if (!paket || !caption || !alt_text) return null;
  return { caption, alt_text, yayin_no: paket.yayin_no, eski: eski || paket.yayin_no !== yayinNo };
}

export function paYayinOlgulari(olgular: PaOlgular, dogrulama: PaDogrulama, anlatim: PaAnlatim) {
  const gecenler = new Set(dogrulama.olgular.filter(({ durum }) => durum === "gecti").map(({ id }) => id));
  const ekrandakiler = new Set(anlatim.lines.flatMap(({ facts }) => facts));
  return olgular.filter(({ id, claim, sources }) =>
    gecenler.has(id) && bagimsizKaynakSayisi(sources) >= 2 && GorunenMetin.safeParse(claim).success)
    .map((olgu) => ({ ...olgu, ekranda: ekrandakiler.has(olgu.id) }))
    .sort((a, b) => Number(a.ekranda) - Number(b.ekranda));
}

export function paYayinMetinleri(
  cikti: z.infer<typeof PaYayin>, olgular: ReturnType<typeof paYayinOlgulari>, kanca: string,
  sarki: { ad: string; sanatci: string; yil: number },
) {
  const secilen = cikti.biliyor.map((id) => {
    const olgu = olgular.find((oge) => oge.id === id);
    if (olgu === undefined) throw new Error(`yayın olgusu doğrulanmadı: ${id}`);
    return olgu;
  }).sort((a, b) => Number(a.ekranda) - Number(b.ekranda));
  const caption = [GorunenMetin.parse(kanca)];
  if (secilen.length) caption.push(["Biliyor muydunuz?", ...secilen.map(({ claim }) => `• ${GorunenMetin.parse(claim)}`)].join("\n"));
  caption.push(`🎵 ${GorunenMetin.parse(sarki.sanatci)} — ${GorunenMetin.parse(sarki.ad)} (${sarki.yil})`);
  const kaynaklar = new Set(secilen.flatMap(({ sources }) => sources.map(kaynakAlani)));
  if (kaynaklar.size) caption.push(`Kaynaklar: ${[...kaynaklar].join(", ")}`);
  const etiketler = cikti.hashtagler.filter((etiket) => etiket.toLowerCase() !== "#plakarkasi");
  caption.push(["#plakarkasi", ...etiketler.slice(0, 7)].join(" "));
  return {
    caption: caption.join("\n\n") + "\n",
    alt_text: cikti.alt_metin + " Altta Türkçe yazılar; ses yalnız Türkçe anlatım.",
  };
}
