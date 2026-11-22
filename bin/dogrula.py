#!/usr/bin/env python3
"""DOĞRULA adımı (insan onayı kapısı).

Son taramadaki her aday için kural: en az 2 BAĞIMSIZ kaynak (farklı kanal ya da kanal + haber/wiki sayfası).
  - >= 2 kaynak  -> "hazir": kuyruk/ONAY.md'ye girer, insan onayını bekler
  - tek kaynak / şüpheli -> "bekler": kuyrukta kalır, sonraki taramada ikinci kaynak çıkarsa yükselir
Bu betik yalnız makinece sayılabileni yapar. Görüntülü kanıtın aynı oyun anını gösterdiği, eski oyun/kurgu/yapay
zekâ sahtesi olmadığı ve haber kaynakları Ajan adımında (istemler/dogrula.md: web araması + kare bakışı)
kontrol edilip `--ek-kaynak` ile eklenir. Onayı yalnız insan verir: `motor.sh onayla <aday_id>`.

Kuyruk oyun başına ayrılır: varsayılan oyun (GTA 6) kuyruk/ köküne, diğerleri kuyruk/<oyun-kisa-adi>/ altına yazar.
Her kayda "video_kaynak" (farklı kanal kimliği sayısı; kimlik yoksa kanal adı; ek kaynaklar girmez) ve "tiklanabilir"
(`durum == "hazir" and video_kaynak >= 2`) eklenir; arayüz kararı buradan okur, kendi hesaplamaz.

Tarama satırı biçimi (tara.py yazar; her satır bir aday, JSON Lines):
  zorunlu: "id", "ornek_baslik", "videolar" (liste; her öğede "kanal" ve "url"), "makine_puani"
  isteğe bağlı: "kara_liste_isareti" (liste), "oyun" ({ad, ...}), "tur" (tür anahtarı); eski GTA 6 taramalarında oyun/tur yoktur.
  Zorunlu anahtar eksikse betik hiçbir şey yazmadan, satırı ve anahtarı söyleyerek 1 ile çıkar.
"oyun" ve "tur" satırdan dogrulama.json'a, oradan onaylanan.jsonl'a taşınır (topla bunları isler/<iş>/is.json'a yazar).

Kullanım: dogrula.py [--oyun AD] [--tarama kuyruk/tarama-X.jsonl] [--ek-kaynak aday_id=url ...]
          dogrula.py --onayla aday_id   (yalnız insan çalıştırır; dizin kimlikten çıkar, onaylanan.jsonl'a ekler)
"""
import argparse
import datetime as dt
import json
import sys
from pathlib import Path

import oyun as oyunmod


def son_tarama(K):
    t = sorted(K.glob("tarama-*.jsonl"))
    if not t:
        sys.exit("tarama yok: önce motor.sh tara")
    return t[-1]


def kanal_sayisi(videolar):
    """Bağımsız kanal sayısı: kanal kimliği varsa farklı kimlikler (kimliksiz video sayılmaz);
    kayıttaki hiçbir videoda kimlik yoksa (eski taramalar) farklı kanal adları."""
    kimlikler = {v["kanal_kimligi"] for v in videolar if v.get("kanal_kimligi")}
    return len(kimlikler) if kimlikler else len({v["kanal"] for v in videolar})


def goster(yol, kok):
    try:
        return "kuyruk/" + str(yol.relative_to(kok))
    except ValueError:
        return str(yol)


def satir_dogrula(i, s):
    """Zorunlu anahtarlar yoksa (satır no 1'den) açık hata ile çık; KeyError yığını gösterme."""
    kim = f"tarama satırı {i}" + (f" ({s['id']})" if isinstance(s, dict) and "id" in s else "")
    if not isinstance(s, dict):
        sys.exit(f"hata: {kim} bir nesne değil")
    for k in ("id", "ornek_baslik", "videolar", "makine_puani"):
        if k not in s:
            sys.exit(f"hata: {kim}: zorunlu '{k}' anahtarı yok")
    if not isinstance(s["videolar"], list):
        sys.exit(f"hata: {kim}: 'videolar' liste olmalı")
    for v in s["videolar"]:
        for k in ("kanal", "url"):
            if not isinstance(v, dict) or k not in v:
                sys.exit(f"hata: {kim}: videolar öğesinde zorunlu '{k}' anahtarı yok")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--oyun", help="oyun adı (yoksa varsayılan oyun = kuyruk/ kökü)")
    ap.add_argument("--tarama")
    ap.add_argument("--ek-kaynak", nargs="*", default=[], help="aday_id=url (haber/wiki/başka kanal)")
    ap.add_argument("--onayla")
    ap.add_argument("--not", dest="onay_notu", default="kullanıcı onayı")
    a = ap.parse_args()
    kok = oyunmod.kuyruk_koku()
    try:
        if a.onayla:
            K = oyunmod.kuyruk_dizini(a.onayla, kok)
        elif a.oyun:
            K = oyunmod.kuyruk_dizini(oyunmod.oyun_bilgisi({"oyun": {"ad": a.oyun}}), kok)
        else:
            K = oyunmod.kuyruk_dizini(oyunmod.oyun_bilgisi({}), kok)
    except ValueError as e:
        sys.exit(f"hata: {e}")
    durum_yolu = K / "dogrulama.json"
    durum = json.loads(durum_yolu.read_text()) if durum_yolu.exists() else {}

    if a.onayla:
        if a.onayla not in durum or durum[a.onayla]["durum"] != "hazir":
            sys.exit(f"{a.onayla} 'hazir' değil; tek kaynaklı aday onaylanamaz")
        o = durum[a.onayla]
        o["tiklanabilir"] = o["durum"] == "hazir" and o.get("video_kaynak", 0) >= 2   # onay anındaki değer; sonra korunur
        kayit = dict(o, onay_zamani=dt.datetime.now().isoformat(timespec="minutes"), onay_notu=a.onay_notu)
        with open(K / "onaylanan.jsonl", "a") as f:
            f.write(json.dumps(kayit, ensure_ascii=False) + "\n")
        durum[a.onayla]["durum"] = "onaylandi"
        durum_yolu.write_text(json.dumps(durum, ensure_ascii=False, indent=1))
        print(f"onaylandı: {a.onayla} -> {goster(K / 'onaylanan.jsonl', kok)} (sonraki: motor.sh topla {a.onayla})")
        return

    tarama = Path(a.tarama) if a.tarama else son_tarama(K)
    satirlar = [json.loads(x) for x in tarama.read_text().splitlines() if x.strip()]
    for i, s in enumerate(satirlar, 1):
        satir_dogrula(i, s)
    for s in satirlar:   # hiçbir şey yazmadan önce: satır başka oyunun kuyruğuna aitse reddet
        try:
            hedef = oyunmod.kuyruk_dizini(s["id"], kok)
        except ValueError as e:
            sys.exit(f"hata: {e}")
        if hedef != K:
            sys.exit(f"hata: {s['id']} bu kuyruğa ait değil ({K}); o oyunun taramasını işlemek için --oyun verin")
    K.mkdir(parents=True, exist_ok=True)
    for s in satirlar:
        d = durum.setdefault(s["id"], {"id": s["id"], "ek_kaynak": [], "durum": "bekler"})
        if d["durum"] == "onaylandi":
            continue
        d.update({"ornek_baslik": s["ornek_baslik"], "videolar": s["videolar"], "makine_puani": s["makine_puani"],
                  "kara_liste_isareti": s.get("kara_liste_isareti", [])})
        for k in ("oyun", "tur"):   # oyun kimliği taramadan onaylanana, oradan işe (topla -> is.json) taşınır
            if k in s:
                d[k] = s[k]
    for e in a.ek_kaynak:
        if "=" not in e:
            sys.exit(f"hata: --ek-kaynak 'aday_id=url' biçiminde olmalı: {e!r}")
        i, url = e.split("=", 1)
        if i not in durum:
            print(f"uyarı: --ek-kaynak için aday bu kuyrukta yok: {i}", file=sys.stderr)
        elif url not in durum[i]["ek_kaynak"]:
            durum[i]["ek_kaynak"].append(url)
    for d in durum.values():
        if d["durum"] == "onaylandi":
            continue
        kanallar = kanal_sayisi(d.get("videolar", []))
        d["video_kaynak"] = kanallar
        d["bagimsiz_kaynak"] = kanallar + len(d["ek_kaynak"])
        if d.get("kara_liste_isareti"):
            d["durum"] = "kara liste - elle bak"   # spoiler/çıplaklık/şüphe sözcüğü: otomatik hazır olamaz
        else:
            d["durum"] = "hazir" if d["bagimsiz_kaynak"] >= 2 else "bekler"
        d["tiklanabilir"] = d["durum"] == "hazir" and d["video_kaynak"] >= 2   # arayüzün tek tanımı
    durum_yolu.write_text(json.dumps(durum, ensure_ascii=False, indent=1))
    hazir = sorted((d for d in durum.values() if d["durum"] == "hazir"), key=lambda d: -d.get("makine_puani", 0))
    bekler = [d for d in durum.values() if d["durum"] == "bekler"]
    md = ["# ONAY KUYRUĞU (insan kapısı)", "", f"Güncelleme: {dt.datetime.now():%Y-%m-%d %H:%M}. "
          "Onay vermeden önce: iki kaynağın aynı oyun anını gösterdiğine, eski oyun / mod / yapay zekâ sahtesi olmadığına "
          "ve hikâye sürprizbozanı içermediğine bak.", "", "## Hazır (>= 2 bağımsız kaynak)", ""]
    for d in hazir:
        md.append(f"- `{d['id']}` — {d['ornek_baslik'][:80]} · {d['bagimsiz_kaynak']} kaynak · puan {d.get('makine_puani')}")
        for v in d.get("videolar", [])[:4]:
            md.append(f"  - {v['kanal']} ({v.get('tarih')}): {v['url']}")
        for u in d["ek_kaynak"]:
            md.append(f"  - ek: {u}")
        md.append(f"  - onay: `motor/motor.sh onayla {d['id']}`")
    kara = [d for d in durum.values() if d["durum"].startswith("kara")]
    md += ["", f"## Kara liste işaretli (spoiler/çıplaklık/şüphe; onaylanamaz, elle bak) — {len(kara)}", ""]
    md += [f"- `{d['id']}` — {d.get('ornek_baslik', '')[:70]} · {', '.join(d.get('kara_liste_isareti', []))}" for d in kara]
    md += ["", f"## Bekleyen (tek kaynak) — {len(bekler)} aday", ""]
    md += [f"- `{d['id']}` — {d.get('ornek_baslik', '')[:80]}" for d in bekler[:20]]
    (K / "ONAY.md").write_text("\n".join(md) + "\n")
    print("\n".join(md))


if __name__ == "__main__":
    main()
