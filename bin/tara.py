#!/usr/bin/env python3
"""TARA adımı: yeni GTA 6 easter egg keşiflerini YouTube aramasıyla bulur, konuya göre kümeler, puanlar.

Çalışan kaynaklar (20 Kas ölçümü, easteregg/tarama/ADAYLAR.md): yt-dlp ytsearch (ytsearchdate YOK),
WebSearch/WebFetch (yalnız Ajan adımında). Reddit RSS/JSON 403 verdiği için burada denenmez.

Yapılan:
  1) ayar.json'daki sorgularla `yt-dlp ytsearchN:` düz listesi (id, başlık, kanal, süre, izlenme)
  2) islenen.jsonl'daki video kimlikleri ve konu anahtarları elenir
  3) kalanların en çok --detay tanesi için tam meta veri (yükleme tarihi, açıklama, kanal kimliği)
  4) --gun günden eski ya da --azami-sure'den uzun videolar atılır
  5) başlıklar konu anahtarına indirgenip kümelenir (her küme = bir aday; bağımsız kanal sayısı = kaynak sayısı)
  6) kaba makine puanı: kaynak sayısı, izlenme/gün, tazelik, görsel tuhaflık sözcükleri
Çıktı: kuyruk/tarama-<zaman, saniyeli>.jsonl ve kuyruk/TARAMA-<zaman>.md (en iyi --n aday).
Makine puanı kabadır; ADAYLAR.md ölçütleriyle (G/M/K/B/T) son puanı Ajan adımı verir (istemler/tara.md).

Kullanım: tara.py [--n 8] [--gun N] [--detay 60] [--oyun AD --kisa-ad X --takma X --yayinci X] [--tur ANAHTAR]
--gun verilmezse tür varsa kataloğun günü (null = tazelik kapalı), yoksa 4.
"""
import argparse
import datetime as dt
import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

import oyun as oyunmod

MOTOR = Path(__file__).resolve().parents[1]
DOLGU = set("""gta 6 vi gta6 gtavi grand theft auto the a an in of and to you is are this that it its i my we
easter egg eggs secret secrets hidden found find finds finding discovered discover new crazy insane must see
rockstar players player fans fan just actually really already location locations guide how where what why
shorts short video 100 trophy achievement leonida vice city jason lucia every most top best ever biggest
""".split())
TUHAF = set("""ufo alien aliens ghost ghosts haunted bigfoot sasquatch monster kraken whale shark zombie
cult body portal skeleton demon crab""".split())  # yalnız somut nesneler: "mystery/creepy" kümelemeyi gevşetiyordu (20 Kas testi)


def video_kaydi(v, d):
    """Düz arama satırı `v` + ayrıntı JSON'ı `d` -> taramadaki video kaydı. Kanal kimliği yalnız `d`'de olur."""
    return {"id": v["id"], "url": d.get("webpage_url"), "baslik": v["baslik"], "kanal": v["kanal"],
            "kanal_kimligi": d.get("channel_id"), "etiket": "@" + (d.get("uploader_id") or "").lstrip("@"),
            "tarih": d.get("upload_date"), "izlenme": v["izlenme"], "sure": v["sure"], "supheli": v.get("supheli")}


def cikti_zamani(simdi=None):
    """Çıktı dosyası adı için zaman damgası (saniyeli: aynı dakikadaki iki tarama birbirini ezmez)."""
    return (simdi or dt.datetime.now()).strftime("%Y%m%d-%H%M%S")


def calis(cmd, zaman=180):
    return subprocess.run(cmd, capture_output=True, text=True, errors="replace", timeout=zaman)


def _sozcukler(metin):
    return re.sub(r"[^a-z0-9 ]", " ", metin.lower()).split()


def dolgu(oyun):
    """DOLGU + oyunun adı, kısa adı ve takma adlarının sözcükleri (küçük harf)."""
    ek = set()
    for a in [oyun["ad"], oyun.get("kisa_ad") or "", *oyun.get("takma_adlar", [])]:
        ek.update(_sozcukler(a))
    return DOLGU | ek


def anahtar(baslik, dolgu_kumesi=DOLGU):
    return [w for w in _sozcukler(baslik) if w not in dolgu_kumesi and len(w) > 2]


def sorgulari_uret(ayar, oyun, tur):
    """tur yoksa ayar.tara.sorgular; varsa kataloğun kalıpları {oyun} -> oyun adı."""
    if not tur:
        if not oyunmod.varsayilan_mi(oyun):
            uygun = ", ".join(k for k, t in ayar.get("turler", {}).items() if t.get("uretilebilir"))
            raise SystemExit(f"{oyun['ad']} için --tur zorunlu (üretilebilir türler: {uygun})")
        return ayar["tara"]["sorgular"]
    t = ayar.get("turler", {}).get(tur)
    if t is None:
        raise SystemExit(f"bilinmeyen tür: {tur!r} (bilinenler: {', '.join(ayar.get('turler', {}))})")
    if not t.get("uretilebilir"):
        raise SystemExit(f"tür üretilebilir değil: {tur!r} (sorgusu yok)")
    return [q.replace("{oyun}", oyun["ad"]) for q in t["sorgular"]]


def gun_farki(tarih, bugun):
    """YYYYMMDD yükleme tarihinden bugüne gün; tarih yoksa None."""
    if not tarih:
        return None
    return (bugun - dt.date(int(tarih[:4]), int(tarih[4:6]), int(tarih[6:8]))).days


def tazelik_gunu(tarih, bugun, esik):
    """Videonun yaşı (gün); None = videoyu at. esik None ise tazelik kapalı: tarihsiz video 3650 gün sayılır."""
    gun = gun_farki(tarih, bugun)
    if esik is None:
        return 3650 if gun is None else gun
    return None if gun is None or gun > esik else gun


def kume_puani(kanal_sayisi, izlenme_gun, tuhaf, en_taze_gun):
    """Kaba makine puanı (formül değişmedi). Tarihi bilinmeyen video için gün 3650 gelir."""
    return 3 * min(kanal_sayisi, 4) + min(izlenme_gun / 20000, 6) + 2 * tuhaf + (3 - min(en_taze_gun, 3))


def _satir_oyunu(d):
    """islenen.jsonl satırının oyun anahtarı (oyun yoksa varsayılan oyun)."""
    o = d.get("oyun")
    return oyunmod.oyun_anahtari((o.get("ad") if isinstance(o, dict) else o) or oyunmod.VARSAYILAN["ad"])


def islenenler(oyun=None):
    ids, konular = set(), []
    p = oyunmod.islenen_yolu()
    ad = oyunmod.oyun_anahtari((oyun or oyunmod.oyun_bilgisi({}))["ad"])
    if p.exists():
        for satir in p.read_text().splitlines():
            if satir.strip():
                d = json.loads(satir)
                if _satir_oyunu(d) != ad:
                    continue
                ids.update(d.get("video_idler", []))
                konular.append(set(d.get("anahtar", [])))
    return ids, konular


def etiketleri_tara(sorgu, bugun):
    """Her video başlığı bir etikete en çok bir oy verir."""
    try:
        # Düz arama kartlarının göreli tarihini YoutubeTabIE yaklaşık upload_date'e çevirir.
        sonuc = calis(["yt-dlp", f"ytsearch40:{sorgu}", "--flat-playlist",
                       "--extractor-args", "youtube:approximate_date",
                       "--extractor-args", "youtubetab:approximate_date",
                       "--print", "%(upload_date)s\t%(title)s"], zaman=45)
    except (OSError, subprocess.TimeoutExpired):
        return []
    if sonuc.returncode:
        return []

    sayac = Counter()
    yazimlar = {}
    tarihsiz = set()
    for satir in sonuc.stdout.splitlines():
        tarih, ayirac, baslik = satir.partition("\t")
        if not ayirac:
            continue
        try:
            gun = gun_farki(tarih.strip(), bugun) if re.fullmatch(r"[0-9]{8}", tarih.strip()) else None
        except ValueError:
            gun = None
        if gun is not None and not 0 <= gun <= 30:
            continue
        gorulen = set()
        for etiket in re.findall(r"(?<!\w)#\w{1,39}(?!\w)", baslik):
            if not etiket[1:].isalnum():
                continue
            anahtar = etiket.casefold()
            if anahtar in gorulen:
                continue
            gorulen.add(anahtar)
            yazimlar.setdefault(anahtar, etiket)
            sayac[anahtar] += 1
            if gun is None:
                tarihsiz.add(anahtar)
    return [{"etiket": yazimlar[e], "sayi": n, **({"tarih_bilinmiyor": True} if e in tarihsiz else {})}
            for e, n in sayac.most_common(20)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--etiketler", metavar="SORGU")
    ap.add_argument("--n", type=int, default=8)
    ap.add_argument("--gun", type=int, default=None)
    ap.add_argument("--oyun")
    ap.add_argument("--kisa-ad")
    ap.add_argument("--takma", action="append", default=[])
    ap.add_argument("--yayinci")
    ap.add_argument("--tur")
    ap.add_argument("--detay", type=int, default=60)
    ap.add_argument("--azami-sure", type=int, default=900)
    a = ap.parse_args()
    if a.etiketler is not None:
        print(json.dumps(etiketleri_tara(a.etiketler, dt.date.today()), ensure_ascii=False))
        return
    oyunmod.eel_verisini_denetle()
    ayar = json.loads((MOTOR / "ayar.json").read_text())
    oyun = oyunmod.oyun_bilgisi({"oyun": {"ad": a.oyun, "kisa_ad": a.kisa_ad, "takma_adlar": a.takma,
                                          "yayinci": a.yayinci}} if a.oyun else {})
    sorgular = sorgulari_uret(ayar, oyun, a.tur)
    gun_esigi = a.gun if a.gun is not None else (ayar["turler"][a.tur]["gun"] if a.tur else 4)  # None = tazelik kapalı
    dolgu_kumesi = dolgu(oyun)
    ids_eski, konular_eski = islenenler(oyun)
    bugun = dt.date.today()

    gorulen = {}
    for q in sorgular:
        r = calis(["yt-dlp", "--flat-playlist", "--no-warnings", "--print",
                   "%(id)s\t%(title)s\t%(channel)s\t%(duration)s\t%(view_count)s",
                   f"ytsearch{ayar['tara'].get('sorgu_basi', 40)}:{q}"])
        for satir in r.stdout.splitlines():
            p = satir.split("\t")
            if len(p) < 5 or p[0] in ids_eski or p[0] in gorulen:
                continue
            gorulen[p[0]] = {"id": p[0], "baslik": p[1], "kanal": p[2],
                             "sure": float(p[3]) if p[3] not in ("NA", "None", "") else None,
                             "izlenme": int(p[4]) if p[4].isdigit() else 0}
        print(f"sorgu '{q}': toplam {len(gorulen)} benzersiz", file=sys.stderr)

    eleme = [e.lower() for e in ayar["tara"].get("eleme_sozcukleri", [])]
    # telif kuralı 8 : spoiler / çıplaklık kara listesi başlıkta geçen videoyu hiç alma
    eleme += [e.lower() for k in ("spoiler", "ciplak") for e in ayar.get("kara_liste", {}).get(k, [])]
    supheli = [e.lower() for e in ayar.get("kara_liste", {}).get("supheli", [])]
    adaylar = [v for v in gorulen.values() if (v["sure"] or 0) <= a.azami_sure
               and not any(re.search(rf"\b{re.escape(e)}\b", v["baslik"].lower()) for e in eleme)]
    adaylar.sort(key=lambda v: -v["izlenme"])
    detayli = []
    for v in adaylar[: a.detay]:
        r = calis(["yt-dlp", "-j", "--skip-download", "--no-warnings", f"https://www.youtube.com/watch?v={v['id']}"], 90)
        if r.returncode or not r.stdout.strip():
            continue
        d = json.loads(r.stdout.splitlines()[0])
        tarih = d.get("upload_date")
        gun = tazelik_gunu(tarih, bugun, gun_esigi)
        if gun is None:
            continue
        # kara liste işareti: spoiler sözcükleri yalnız başlıkta (açıklamalarda "credits" vb. genel geçer),
        # çıplaklık + şüphe sözcükleri başlık + açıklamada
        kl = ayar.get("kara_liste", {})
        baslik = v["baslik"].lower()
        metin = (v["baslik"] + " " + (d.get("description") or "")[:1500]).lower()
        v["supheli"] = sorted({e for e in kl.get("spoiler", []) if re.search(rf"\b{re.escape(e)}\b", baslik)} |
                              {e for e in kl.get("ciplak", []) + kl.get("supheli", [])
                               if re.search(rf"\b{re.escape(e)}\b", metin)})
        v.update({"tarih": tarih, "gun": max(gun, 0), "etiket": "@" + (d.get("uploader_id") or "").lstrip("@"),
                  "kanal_url": d.get("channel_url"), "aciklama": (d.get("description") or "")[:600],
                  "url": d.get("webpage_url"), "ayrinti": d})
        detayli.append(v)

    # kümele: anahtar sözcük kümesi Jaccard >= 0,34 ya da ortak tuhaf sözcük
    kumeler = []
    for v in detayli:
        k = set(anahtar(v["baslik"], dolgu_kumesi))
        if not k:
            continue
        for c in kumeler:
            j = len(k & c["anahtar"]) / max(len(k | c["anahtar"]), 1)
            if j >= 0.34 or (k & c["anahtar"] & TUHAF):
                c["videolar"].append(v)
                c["anahtar"] |= k
                break
        else:
            kumeler.append({"anahtar": k, "videolar": [v]})
    sonuc = []
    for c in kumeler:
        if any(len(c["anahtar"] & e) / max(len(c["anahtar"] | e), 1) >= 0.5 for e in konular_eski if e):
            continue
        kanallar = {v["ayrinti"].get("channel_id") or v["kanal"] for v in c["videolar"]}
        ipd = sum(v["izlenme"] / max(v["gun"], 0.5) for v in c["videolar"])
        tuhaf = len(c["anahtar"] & TUHAF)
        puan = kume_puani(len(kanallar), ipd, tuhaf, min(v["gun"] for v in c["videolar"]))
        en_iyi = max(c["videolar"], key=lambda v: v["izlenme"])
        bugunku_id = "-".join(sorted(c["anahtar"] & TUHAF) or anahtar(en_iyi["baslik"], dolgu_kumesi)[:3]) or en_iyi["id"]
        sonuc.append({"id": oyunmod.aday_kimligi(oyun, bugunku_id), "oyun": oyun, "tur": a.tur,
                      "ornek_baslik": en_iyi["baslik"], "anahtar": sorted(c["anahtar"]),
                      "kanal_sayisi": len(kanallar), "izlenme_gun": round(ipd), "makine_puani": round(puan, 1),
                      "dogrulama": "aday (>=2 kanal)" if len(kanallar) >= 2 else "tek kaynak - bekler",
                      "kara_liste_isareti": sorted({w for v in c["videolar"] for w in v.get("supheli", [])}),
                      "videolar": [video_kaydi(v, v["ayrinti"]) for v in sorted(c["videolar"], key=lambda v: -v["izlenme"])]})
    sonuc.sort(key=lambda s: -s["makine_puani"])
    zaman = cikti_zamani()
    kuyruk = oyunmod.kuyruk_dizini(oyun, oyunmod.kuyruk_koku())
    kuyruk.mkdir(parents=True, exist_ok=True)
    (kuyruk / f"tarama-{zaman}.jsonl").write_text("".join(json.dumps(s, ensure_ascii=False) + "\n" for s in sonuc))
    md = [f"# Tarama {zaman} - {oyun['ad']} / {a.tur or 'türsüz'}", "", f"{len(gorulen)} benzersiz video, {len(detayli)} tanesi " + (f"son {gun_esigi} günde; " if gun_esigi is not None else "(tazelik süzgeci kapalı); ") +
          f"{len(sonuc)} konu kümesi (işlenenler elendi). Makine puanı kaba; son puan ajan/insan.", "",
          "| # | Aday | Kanal | İzl/gün | Puan | Doğrulama | Örnek |", "|---|---|---|---|---|---|---|"]
    for i, s in enumerate(sonuc[: a.n], 1):
        v = s["videolar"][0]
        md.append(f"| {i} | `{s['id']}` | {s['kanal_sayisi']} | {s['izlenme_gun']} | {s['makine_puani']} | "
                  f"{s['dogrulama']} | [{v['baslik'][:60]}]({v['url']}) |")
    (kuyruk / f"TARAMA-{zaman}.md").write_text("\n".join(md) + "\n")
    print("\n".join(md))
    print(f"\n-> {kuyruk / f'tarama-{zaman}.jsonl'}")


if __name__ == "__main__":
    main()
