import pytest

from test_kur_parca import kur_modul  # noqa: F401 - pytest fixture'ı


@pytest.mark.parametrize("onek,metin,beklenen", [
    ("STEP ", "STEP 1: TOWER", "STEP 1: TOWER"),
    (" STEP ", "  step 1: Tower  ", "STEP 1: TOWER"),
    ("STEP ", "1: TOWER", "STEP 1: TOWER"),
    ("STEP ", "STEPS", "STEP STEPS"),
    ("STEP ", "STEP: TOWER", "STEP: TOWER"),
    ("", " tower ", " TOWER "),
])
def test_sayac_metni(kur_modul, onek, metin, beklenen):
    assert kur_modul.sayac_metni(onek, metin) == beklenen
