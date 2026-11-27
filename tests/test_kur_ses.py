"""Sınırlama sonrası miks ses yüksekliği."""
import numpy as np

from test_kur_parca import kur_modul  # noqa: F401


def test_hedefe_getir_tepeli_sinyalde_hedefi_tutar(kur_modul):
    sr = 48000
    x = np.random.default_rng(27).standard_normal((20 * sr, 2), dtype=np.float32) * 0.07
    darbeler = np.arange(sr // 4, len(x), sr // 2)[:, None] + np.arange(16)
    x[darbeler] = np.tile([2.0, -2.0], 8)[:, None]
    assert 20 * np.log10(np.abs(x).max() / np.sqrt(np.mean(x ** 2))) > 20

    tavan = 10 ** (-1.5 / 20)
    cikti, son = kur_modul.hedefe_getir(x, -14, tavan)

    olculen = kur_modul.lufs_olc(cikti)
    assert olculen is not None and abs(olculen + 14) <= 0.5
    assert son == olculen
    assert np.abs(cikti).max() <= tavan + 1e-4


def test_hedefe_getir_sessizde_none(kur_modul):
    x = np.zeros((48000, 2), np.float32)

    cikti, son = kur_modul.hedefe_getir(x, -14, 10 ** (-1.5 / 20))

    assert son is None
    assert np.array_equal(cikti, x)


def test_hedefe_getir_tur_siniri(kur_modul, monkeypatch):
    cagrilar = 0

    def lufs_olc(_x):
        nonlocal cagrilar
        cagrilar += 1
        return -28.0

    monkeypatch.setattr(kur_modul, "lufs_olc", lufs_olc)
    x = np.full((48000, 2), 0.1, np.float32)

    cikti, son = kur_modul.hedefe_getir(x, -14, 10 ** (-1.5 / 20), tur=1)

    assert cagrilar == 2
    assert son == -28.0
    np.testing.assert_allclose(cikti, x * 10 ** (6 / 20), atol=1e-6)
