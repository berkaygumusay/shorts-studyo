"""Altın (karakterizasyon) testleri: montaj/kur.py'nin BUGÜNKÜ davranışını kilitler.

Beklenen değerler kodun bugün ürettiği çıktıdır; "doğru" olduğu iddiası değildir. Bir hız/kalite değişikliği
bunlardan birini düşürürse davranış farkı bilerek yapılmıştır ya da kazara. Piksel/bayt karşılaştırması yok:
yalnız metin, sayı ve yapı. Ses için LUFS ve tepe ölçülür.
"""
import importlib.util
import re
import subprocess
from pathlib import Path

import numpy as np
import pytest

KOK = Path(__file__).resolve().parent.parent


def _kur_yukle():
    spec = importlib.util.spec_from_file_location("kur_altin", KOK / "montaj" / "kur.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


kur = _kur_yukle()
SR = kur.SR


def k(kelime, bas, son):
    return {"word": kelime, "start": bas, "end": son}


# ---------------------------------------------------------------- kelimeleri_duzelt
def test_kelimeleri_duzelt_birlestirir_ve_cumle_sonunu_korur():
    kel = [k("Hello", 0, .3), k("a", .35, .4), k(".M.", .45, .6), k("at", .62, .7), k("5", .7, .8),
           k("p.m.", .8, .9), k("the", 1.0, 1.1), k("end.", 1.1, 1.3)]
    out = kur.kelimeleri_duzelt(kel, [["a", ".m.", "AM"], ["p.m.", "PM"]])
    assert out == [k("Hello", 0, .3), k("AM.", .35, .6), k("at", .62, .7), k("5", .7, .8), k("PM.", .8, .9),
                   k("the", 1.0, 1.1), k("end.", 1.1, 1.3)]
    # girdi değişmez
    assert len(kel) == 8 and kel[1]["word"] == "a"


def test_kelimeleri_duzelt_buyuk_kucuk_ve_noktalama_yok_sayilir():
    out = kur.kelimeleri_duzelt([k("Dr.", 0, 1), k("Who?", 1, 2), k("is", 2, 3)], [["dr", "who", "DOCTOR"]])
    assert out == [k("DOCTOR?", 0, 2), k("is", 2, 3)]


def test_kelimeleri_duzelt_kural_yoksa_ayni_liste():
    kel = [k("a", 0, 1), k("b", 1, 2)]
    out = kur.kelimeleri_duzelt(kel, [])
    assert out == kel and out is not kel


# ---------------------------------------------------------------- altyazi_parcala
CUMLE = "There's a huge secret hidden in the old train station, near the bridge. Nobody noticed it for years!".split()
# 0,25 sn adımla konuşulur; "train"dan itibaren 0,5 sn duraklama (boşluk kırma)
KEL = [k(w, i * 0.25 + (0.5 if i >= 8 else 0), i * 0.25 + 0.2 + (0.5 if i >= 8 else 0)) for i, w in enumerate(CUMLE)]


def ozet(parcalar):
    return [(b, s, y) for b, s, y, _ in parcalar]


def test_altyazi_parcala_varsayilan():
    assert ozet(kur.altyazi_parcala(KEL, {}, 4.6)) == [
        (0.0, 0.75, "There's a huge"),
        (0.75, 1.25, "secret hidden"),
        (1.25, 2.3, "in the old"),
        (2.5, 3.0, "train station"),
        (3.0, 3.75, "near the bridge"),
        (3.75, 4.5, "Nobody noticed it"),
        (4.5, 4.6, "for years!"),
    ]


def test_altyazi_parcala_kelime_zamanlari_ve_noktalama_atma():
    p = kur.altyazi_parcala(KEL, {}, 4.6)
    assert p[3][3] == [("train", 2.5), ("station", 2.75)]
    # varsayılan: kelime sonu ,;: ve . atılır; ! ? kalır
    assert p[6][3] == [("for", 4.5), ("years!", 4.75)]
    tek = kur.altyazi_parcala([k("hi,", 0, .1), k("you.", .12, .2)], {"en_cok_kelime": 3}, 1.0)
    assert [y for _, _, y, _ in tek] == ["hi", "you"]   # virgülden sonra parça biter, noktalama yazılmaz


def test_altyazi_parcala_buyuk_harf_noktalama_harf_siniri_kuyruk():
    cfg = {"buyuk_harf": True, "en_cok_harf": 16, "kuyruk": 0.3, "noktalama": True}
    assert ozet(kur.altyazi_parcala(KEL, cfg, 4.6)) == [
        (0.0, 0.75, "THERE'S A HUGE"),
        (0.75, 1.25, "SECRET HIDDEN"),
        (1.25, 2.25, "IN THE OLD"),
        (2.5, 3.0, "TRAIN STATION,"),
        (3.0, 3.75, "NEAR THE BRIDGE."),
        (3.75, 4.25, "NOBODY NOTICED"),
        (4.25, 4.6, "IT FOR YEARS!"),
    ]


def test_altyazi_parcala_en_cok_kelime_iki():
    assert ozet(kur.altyazi_parcala(KEL, {"en_cok_kelime": 2}, 4.6)) == [
        (0.0, 0.5, "There's a"),
        (0.5, 1.0, "huge secret"),
        (1.0, 1.5, "hidden in"),
        (1.5, 2.3, "the old"),
        (2.5, 3.0, "train station"),
        (3.0, 3.25, "near"),
        (3.25, 3.75, "the bridge"),
        (3.75, 4.25, "Nobody noticed"),
        (4.25, 4.6, "it for"),
        (4.75, 4.6, "years!"),   # bugün: süre sınırı (4.6) başlangıçtan önce kalırsa bas > son olur
    ]


def test_altyazi_parcala_bag_kelime_sonraki_parcaya_gecer():
    # "of" parça sonunda kalırsa kısa bir sonraki parçaya taşınır
    kel = [k("one", 0, .1), k("two", .1, .2), k("of", .2, .3), k("him", .3, .4)]
    p = kur.altyazi_parcala(kel, {"en_cok_kelime": 3, "en_cok_harf": 11}, 5)
    assert [y for _, _, y, _ in p] == ["one two", "of him"]


def test_altyazi_parcala_bos_kelime_atlanir():
    p = kur.altyazi_parcala([k(" ", 0, .1), k("a", .1, .2)], {}, 1)
    assert [y for _, _, y, _ in p] == ["a"]
    assert kur.altyazi_parcala([], {}, 1) == []


# ---------------------------------------------------------------- Cekim.kamera / matris
def cekim(d, **ayar):
    return kur.Cekim({"bas": 0, "son": 2.0, "kaynak": "A", "kt": 0, **d}, ayar, {"A": {"dosya": "x.mp4"}})


def yakin(a, b):
    return a == pytest.approx(b, abs=1e-6)


def test_kamera_u_anahtari_sureye_oranlanir_ve_uclarda_sabit():
    c = cekim({"kadraj": [{"u": 0, "x": .3, "y": .4, "z": 1.0}, {"u": 1, "x": .7, "y": .6, "z": 2.0}]})
    beklenen = {-1: (.3, .4, 1.0), 0: (.3, .4, 1.0), .5: (.3625, .43125, 1.15625), 1: (.5, .5, 1.5),
                1.5: (.6375, .56875, 1.84375), 2: (.7, .6, 2.0), 3: (.7, .6, 2.0)}
    for t, v in beklenen.items():
        assert yakin(c.kamera(t), v), t


def test_kamera_t_anahtari_sirasiz_ve_egrili():
    # t (saniye) anahtarı; liste sırasız verilir, sıralanır; segmentin eğrisi VARIŞ anahtarındadır
    c = cekim({"kadraj": [{"t": 1.5, "x": .8, "y": .5, "z": 1.5, "egri": "o"},
                          {"t": 0, "x": .2, "y": .5, "z": 1.0},
                          {"t": .5, "x": .5, "y": .5, "z": 3.0, "egri": "i"}]})
    beklenen = {-1: (.2, .5, 1.0), 0: (.2, .5, 1.0), .25: (.2375, .5, 1.25), .5: (.5, .5, 3.0),
                1: (.7625, .5, 1.6875), 1.5: (.8, .5, 1.5), 2: (.8, .5, 1.5)}
    for t, v in beklenen.items():
        assert yakin(c.kamera(t), v), t


def test_kamera_kadraj_yoksa_merkez_ve_z_bir():
    c = cekim({})
    assert c.anahtar == [{"u": 0, "x": .5, "y": .5, "z": 1.0}]
    assert c.kamera(1) == (.5, .5, 1.0)


def matris(d, t, Wo=1080, Ho=1920, sw=1280, sh=720, **ayar):
    return cekim(d, **ayar).matris(t, Wo, Ho, sw, sh)


def esit(m, beklenen):
    """float32 matris, 3 ondalıkta beklenen listeye eşit mi (float32 yuvarlama payı)."""
    assert m.shape == (2, 3)
    assert np.allclose(m, np.array(beklenen, np.float32), atol=2e-3), m.tolist()


def test_matris_vurus_varsayilan_ve_sonme():
    # varsayılan vuruş %5, 0,22 sn'de söner; z=1'de 1280x720 kaynaktan 9:16 kırpma: ölçek 2,6667
    esit(matris({}, 0), [[2.8, 0, -1252.0], [0, 2.8, -48.0]])
    esit(matris({}, .1), [[2.6883, 0, -1180.5149], [0, 2.6883, -7.7896]])
    for t in (.22, 1.0):
        esit(matris({}, t), [[2.6667, 0, -1166.6667], [0, 2.6667, 0]])
    assert matris({}, 0).dtype == np.float32


def test_matris_vurus_kapali_ve_ozel():
    for t in (0, .1, .22, 1.0):   # çekimde vurus=0: hiç yakınlık yok
        esit(matris({"vurus": 0}, t), [[2.6667, 0, -1166.6667], [0, 2.6667, 0]])
    ozel = {"vurus": .2}
    esit(matris(ozel, 0, vurus_sure=.5), [[3.2, 0, -1508.0], [0, 3.2, -192.0]])
    esit(matris(ozel, .1, vurus_sure=.5), [[2.9397, 0, -1341.4293], [0, 2.9397, -98.304]])
    esit(matris(ozel, 1.0, vurus_sure=.5), [[2.6667, 0, -1166.6667], [0, 2.6667, 0]])
    # ayar düzeyinde vuruş, çekim düzeyi yoksa geçerli
    esit(matris({}, 0, vurus=0.2, vurus_sure=.5), [[3.2, 0, -1508.0], [0, 3.2, -192.0]])


def test_matris_yakinlik_ve_kenara_kirpma():
    yak = {"kadraj": [{"u": 0, "x": .1, "y": .9, "z": 2.5}]}
    # kırpma kutusu kaynak dışına taşmaz: x=0,1 -> sol kenara, y=0,9 -> alt kenara yapışır
    esit(matris(yak, 1.0), [[6.6667, 0, -313.3333], [0, 6.6667, -2880.0]])
    # kaynak 9:16'dan dar: genişlik tüm kaynak, yükseklik oranla
    esit(matris({}, .5, sw=400, sh=1000), [[2.7, 0, 0], [0, 2.7, -390.0]])


# ---------------------------------------------------------------- egri / flas_kazanc
def test_egri_degerleri():
    # (ad, u) -> değer; u [0,1]'e kırpılır; bilinmeyen ad doğrusal
    beklenen = {"io": [0.0, 0.0, .15625, .5, 1.0, 1.0], "o": [0.0, 0.0, .578125, .875, 1.0, 1.0],
                "i": [0.0, 0.0, .015625, .125, 1.0, 1.0], "x": [0.0, 0.0, .25, .5, 1.0, 1.0]}
    for ad, vs in beklenen.items():
        assert [kur.egri(ad, u) for u in (-1, 0, .25, .5, 1, 2)] == pytest.approx(vs), ad
    assert kur.smooth(-3) == 0 and kur.smooth(3) == 1


def test_flas_kazanc():
    fl = [{"t": 1.0}, {"t": 3.0, "sure_once": 0.5, "sure_sonra": 1.0, "guc": 0.6}]
    beklenen = {0: 0.0, .5: 0.0, .88: 0.0, .94: .125, 1.0: 1.0, 1.1: .36443, 1.2: .07872, 1.35: 0.0, 2.5: 0.0,
                2.75: .125, 3.0: 1.0, 3.5: .125, 4.0: 0.0, 5: 0.0}
    for t, g in beklenen.items():
        assert kur.flas_kazanc(fl, t) == pytest.approx(g, abs=1e-5), t
    assert kur.flas_kazanc([], 1.0) == 0.0


def test_flas_kazanc_guc_tum_flaslarin_en_buyugudur():
    # BUGÜNKÜ davranış (şüpheli): "guc" flaş başına değil, listedeki en büyük guc ile tüm flaşlara uygulanır
    assert kur.flas_kazanc([{"t": 1.0, "guc": 0.5}], 1.0) == pytest.approx(0.5)
    assert kur.flas_kazanc([{"t": 1.0, "guc": 0.5}, {"t": 5.0, "guc": 1.0}], 1.0) == pytest.approx(1.0)


# ---------------------------------------------------------------- ses: konuşma kısma, sınırlayıcı
def test_konusma_kisma_sekli_ve_sinirlari():
    nar = np.zeros((SR * 3, 2), np.float32)
    nar[SR // 2:SR * 2] = 0.3   # 0,5-2,0 sn konuşma
    g = kur.konusma_kisma(nar, -6)
    assert g.shape == (SR * 3,) and g.dtype == np.float32
    assert float(g.min()) == pytest.approx(0.5012, abs=1e-4) and float(g.max()) == 1.0   # -6 dB
    at = lambda t: float(g[int(t * SR)])
    # konuşmadan ~0,1 sn önce kısılmaya başlar, bittikten ~0,15-0,3 sn sonra açılır (0,25 sn tutma + 0,08 sn yumuşatma)
    assert [at(t) for t in (0, .3)] == [1.0, 1.0]
    assert [round(at(t), 4) for t in (.45, .5, .6, 1, 1.9, 2.0, 2.1)] == [0.5012] * 7
    assert [at(t) for t in (2.3, 2.8)] == [1.0, 1.0]
    assert float(kur.konusma_kisma(nar, -12).min()) == pytest.approx(0.2512, abs=1e-4)
    assert float(kur.konusma_kisma(np.zeros_like(nar), -6).min()) == 1.0   # sessiz anlatımda kısma yok


def test_sinirla_tavani_asmaz_altini_degistirmez():
    x = np.zeros((SR, 2), np.float32)
    x[:, 0] = np.sin(np.arange(SR) * 0.05) * 2.0
    x[SR // 2, 1] = 3.0
    y = kur.sinirla(x, 0.5)
    assert y.shape == x.shape and y.dtype == np.float32
    assert float(np.abs(y).max()) == pytest.approx(0.5, abs=1e-6)
    assert float(np.abs(y[SR // 2]).max()) == pytest.approx(0.5, abs=1e-6)
    alti = np.full((SR, 2), 0.2, np.float32)
    assert np.array_equal(kur.sinirla(alti, 0.5), alti)


# ---------------------------------------------------------------- miks: -14 LUFS, tepe
def ff(*a):
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", *a], check=True)


def olc(yol):
    r = subprocess.run(["ffmpeg", "-nostdin", "-i", str(yol), "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r)[-1]), float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r)[-1])


@pytest.fixture(scope="module")
def ses_dosyalari(tmp_path_factory):
    d = tmp_path_factory.mktemp("miks")
    ff("-f", "lavfi", "-i", "sine=f=300:r=48000:d=2", "-ac", "1", str(d / "n.wav"))
    ff("-f", "lavfi", "-i", "sine=f=180:r=48000:d=3", "-ac", "2", str(d / "m.wav"))
    ff("-f", "lavfi", "-i", "sine=f=900:r=48000:d=0.5", "-ac", "1", str(d / "s.wav"))
    return d


def test_miks_hedef_lufs_ve_tepe(ses_dosyalari):
    d = ses_dosyalari
    T = {"ayar": {"anlatim": str(d / "n.wav"), "muzik": {"dosya": str(d / "m.wav"), "db": -16, "konusmada_kis_db": -6}},
         "sfx": [{"t": .5, "dosya": str(d / "s.wav"), "db": -10}]}
    cikti = d / "tam.wav"
    metin = kur.miks(T, [], 0.0, 2.0, cikti)
    assert re.fullmatch(r"anlatım, müzik, 1 SFX, miks -15\.\d -> -1[34]\.\d LUFS \(\d tur\)", metin), metin
    lufs, tepe = olc(cikti)
    assert lufs == pytest.approx(-14.0, abs=0.15)
    assert tepe <= -2.0 + 1e-6
    ak = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels",
                         "-of", "csv=p=0", str(cikti)], capture_output=True, text=True).stdout.strip()
    assert ak == "pcm_s24le,48000,2"
    assert kur.ses_oku(cikti).shape == (2 * SR, 2)   # [bas, son] aralığı kadar örnek


def test_miks_yalniz_anlatim_ve_ozel_hedef(ses_dosyalari):
    d = ses_dosyalari
    cikti = d / "az.wav"
    metin = kur.miks({"ayar": {"anlatim": str(d / "n.wav"), "ses_lufs": -20}}, [], 0.0, 1.0, cikti)
    assert re.fullmatch(r"anlatım, miks -1\d\.\d -> -(19|20)\.\d LUFS \(\d tur\)", metin), metin
    assert olc(cikti)[0] == pytest.approx(-20.0, abs=0.3)
    assert kur.ses_oku(cikti).shape == (SR, 2)


def test_lufs_olc_sessizlikte_yok():
    assert kur.lufs_olc(np.zeros((SR, 2), np.float32)) is None
