import hashlib
import sys
from pathlib import Path

import pytest

BIN = Path(__file__).resolve().parent.parent / "bin"
sys.path.insert(0, str(BIN))


@pytest.fixture(scope="module")
def bos_ocr(tmp_path_factory):
    """Alt süreçli kontrol testlerinde derleme yapmadan boş OCR çıktısı ver."""
    dizin = tmp_path_factory.mktemp("ocr")
    ozet = hashlib.sha256((BIN / "ocr.swift").read_bytes()).hexdigest()[:12]
    ikili = dizin / f"ocr-{ozet}"
    ikili.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
    ikili.chmod(0o755)
    with pytest.MonkeyPatch.context() as mp:
        mp.setenv("SHORTS_ONBELLEK", str(dizin))
        yield
