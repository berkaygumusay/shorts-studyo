"""Kullanım: python tts_cartesia.py <EP> --voice <id> | tahmin <EP> --voice <id> | voices | say <metin> --voice <id> --ucretli."""

import base64
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import wave

from ortak import (ROOT, SATIR_KIMLIGI, Parser, calistir, dolu_metin, iso_now, metin_girdileri, metin_ozeti,
                   onay_gecerli, onay_sorunu, read_json, write_json, write_json_atomic)


API = "https://api.cartesia.ai"
VERSION = "2026-08-14"
MODEL = "sonic-3.6"
SR = 44100


def api_key():
    key = os.environ.get("CARTESIA_API_KEY", "").strip()
    if key:
        return key
    settings = ROOT / "ayar.json"
    cartesia = read_json(settings).get("seslendir", {}).get("cartesia", {}) if settings.is_file() else {}
    service = cartesia.get("anahtar_zinciri") or "sliverstudio-cartesia"
    try:
        key = subprocess.run(["security", "find-generic-password", "-s", service, "-w"],
                             capture_output=True, text=True, errors="replace", check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        key = ""
    if not key:
        print(f"Cartesia API anahtarı yok: Anahtar Zinciri servisi '{service}'", file=sys.stderr)
        raise SystemExit(2)
    return key


def req(path, body=None, accept="application/json"):
    request = urllib.request.Request(
        API + path, data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization": f"Bearer {api_key()}", "Cartesia-Version": VERSION,
                 "Content-Type": "application/json", "Accept": accept},
    )
    try:
        return urllib.request.urlopen(request, timeout=120)
    except urllib.error.HTTPError as error:
        error.close()
        raise ValueError(f"Cartesia HTTP {error.code}") from None
    except (OSError, ValueError):
        raise ValueError("Cartesia bağlantısı kurulamadı") from None


def synth(text, voice, model, speed=None, emotion=None, lang="en"):
    body = {"model_id": model, "transcript": text, "voice": {"mode": "id", "id": voice}, "language": lang,
            "output_format": {"container": "raw", "encoding": "pcm_s16le", "sample_rate": SR},
            "add_timestamps": True}
    generation = {field: value for field, value in (("speed", speed), ("emotion", emotion)) if value is not None}
    if generation:
        body["generation_config"] = generation
    pcm, words = bytearray(), []
    try:
        with req("/tts/sse", body, accept="text/event-stream") as response:
            for raw in response:
                line = raw.decode().strip()
                if not line.startswith("data:"):
                    continue
                event = json.loads(line[5:].strip() or "{}")
                kind = event.get("type")
                if kind == "chunk" and event.get("data"):
                    pcm.extend(base64.b64decode(event["data"]))
                elif kind == "timestamps":
                    times = event.get("word_timestamps") or {}
                    words.extend({"w": word, "start": start, "end": end} for word, start, end in
                                 zip(times.get("words", []), times.get("start", []), times.get("end", [])))
                elif kind == "error":
                    raise ValueError("Cartesia sentez hatası")
                elif kind == "done":
                    break
    except (json.JSONDecodeError, UnicodeError, TypeError, AttributeError, OSError):
        raise ValueError("Cartesia yanıtı okunamadı") from None
    if not pcm:
        raise ValueError("Cartesia ses döndürmedi")
    return bytes(pcm), words


def write_wav(path, pcm):
    with wave.open(str(path), "wb") as wav:
        wav.setparams((1, 2, SR, 0, "NONE", "not compressed"))
        wav.writeframes(pcm)


def effective_lines(narration, overrides, args):
    seen = set()
    for line in narration["lines"]:
        identity = line["id"]
        if not isinstance(identity, str) or not SATIR_KIMLIGI.fullmatch(identity) or identity in seen:
            raise ValueError(f"geçersiz satır kimliği: {identity}")
        seen.add(identity)
        override = overrides.get(identity, {})
        if isinstance(override, str):
            override = {"say": override}
        options = (override.get("say", line.get("say", line["text"])), line.get("voice", args.voice),
                   line.get("model", args.model), override.get("speed", line.get("speed", args.speed)),
                   override.get("emotion", line.get("emotion", args.emotion)), args.lang)
        digest = hashlib.sha1(json.dumps(options).encode()).hexdigest()[:16]
        yield identity, options, digest


def episode(args, estimate):
    ep = Path(args.ep)
    if not estimate:
        valid, issue = onay_gecerli(ep)
        if not valid:
            print(f"onay yok ya da metin onaydan sonra değişmiş: script/onay.json ({issue})", file=sys.stderr)
            return 2
        if not dolu_metin(args.voice):
            print("Kullanım: bölüm modu --voice <id> gerektirir", file=sys.stderr)
            return 2
    raw, say, digest = metin_girdileri(ep)
    lines = list(effective_lines(json.loads(raw), json.loads(say) if say is not None else {}, args))
    if not lines:
        raise ValueError("anlatım satırı yok")
    if estimate:
        return render_episode(ep / "audio/voice", lines, args, digest, estimate=True)

    lock = ep / "out/.kilit"
    lock.parent.mkdir(exist_ok=True)
    try:
        lock.mkdir()
    except FileExistsError:
        print("tts_cartesia: bu bölümde başka bir ses, yapım veya karışım çalışıyor (out/.kilit)", file=sys.stderr)
        return 1
    try:
        # Validate the same byte snapshot that will actually be sent for synthesis.
        issue = onay_sorunu(ep, digest)
        if issue or metin_ozeti(ep) != digest:
            print("onay yok ya da metin onaydan sonra değişmiş: script/onay.json "
                  f"({issue or 'metin onaydan sonra değişmiş'})", file=sys.stderr)
            return 2
        return render_episode(ep / "audio/voice", lines, args, digest, estimate=False)
    finally:
        lock.rmdir()


def render_episode(out, lines, args, digest, *, estimate):
    cache = out / ".cache"
    source = out / "kaynak.json"
    if not estimate:
        cache.mkdir(parents=True, exist_ok=True)
        source.unlink(missing_ok=True)
    durations, all_words, seen = {}, {}, set()
    paid = cached = 0
    for identity, options, cache_key in lines:
        text = options[0]
        wav_path, json_path = cache / f"{cache_key}.wav", cache / f"{cache_key}.json"
        exists = wav_path.is_file() and json_path.is_file()
        repeat = cache_key in seen
        hit = not args.force and (exists or repeat)
        if hit and exists:
            cached += len(text)
        if not hit:
            paid += len(text)
        if estimate:
            status = "önbellekte" if hit and exists else "tekrar" if hit else "ücretli"
            print(f"{identity}: {len(text)} karakter · {status}")
            if not exists:
                seen.add(cache_key)
            continue
        if not hit:
            pcm, words = synth(*options)
            with tempfile.TemporaryDirectory(dir=cache) as temp:
                pending_wav, pending_json = Path(temp) / wav_path.name, Path(temp) / json_path.name
                write_wav(pending_wav, pcm)
                write_json(pending_json, words)
                os.replace(pending_json, json_path)
                os.replace(pending_wav, wav_path)
        with wave.open(str(wav_path)) as wav:
            duration = wav.getnframes() / wav.getframerate()
        target = out / f"{identity}.wav"
        target.unlink(missing_ok=True)
        os.link(wav_path, target)
        durations[identity] = round(duration, 3)
        all_words[identity] = read_json(json_path)
        print(f"{identity:5s} {duration:5.2f} sn  {text[:60]}")
    if estimate:
        print(f"tahmin: {paid} ücretli karakter (önbellekte {cached}) · Cartesia ≈ 1 kredi/karakter")
    else:
        ep = out.parent.parent
        if metin_ozeti(ep) != digest or onay_sorunu(ep, digest):
            raise ValueError("ses üretilirken metin veya onay değişti")
        expected = {f"{identity}.wav" for identity in durations}
        for path in out.iterdir():
            if path.name.lower().endswith(".wav") and path.is_file() and path.name not in expected:
                path.unlink()
        write_json_atomic(out / "dur.json", durations)
        write_json_atomic(out / "words.json", all_words)
        settings = {key: getattr(args, key) for key in ("voice", "model", "lang", "speed", "emotion")}
        write_json_atomic(source, settings | {"metin_sha256": digest, "tarih": iso_now()})
        print(f"toplam {sum(durations.values()):.1f} sn · bu çalıştırmada ücretli karakter ≈ {paid} (≈1 kredi/karakter)")
    return 0


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    parser = Parser(description=__doc__)
    parser.add_argument("--lang", default="en")
    if mode == "voices":
        parser.add_argument("--q")
        args = parser.parse_args(sys.argv[2:])
        query = {"limit": 100, "language": args.lang}
        if args.q:
            query["q"] = args.q
        with req("/voices?" + urllib.parse.urlencode(query)) as response:
            voices = json.load(response)
        for voice in voices if isinstance(voices, list) else voices.get("data", []):
            print(f"{voice.get('id')}  {voice.get('name')}  [{voice.get('gender', '?')}]  {(voice.get('description') or '')[:70]}")
        return 0
    parser.add_argument("--voice", required=mode == "tahmin")
    parser.add_argument("--model", default=MODEL)
    parser.add_argument("--speed", type=float)
    parser.add_argument("--emotion")
    if mode == "say":
        parser.add_argument("text")
        parser.add_argument("--ucretli", action="store_true")
        parser.add_argument("-o", type=Path, default=Path("deneme.wav"))
        args = parser.parse_args(sys.argv[2:])
        if not args.ucretli:
            print("say: ücretli deneme; --ucretli ile çağır (insan onayıyla)", file=sys.stderr)
            return 2
        if not dolu_metin(args.voice):
            parser.error("say --voice <id> gerektirir")
        pcm, words = synth(args.text, args.voice, args.model, args.speed, args.emotion, args.lang)
        write_wav(args.o, pcm)
        write_json(args.o.with_suffix(".json"), {"say": args.text, "voice": args.voice, "model": args.model,
                                                "speed": args.speed, "emotion": args.emotion, "words": words})
        print(f"{args.o}: {len(pcm) / 2 / SR:.2f} sn, {len(words)} kelime")
        return 0
    parser.add_argument("ep")
    parser.add_argument("--force", action="store_true")
    estimate = mode == "tahmin"
    args = parser.parse_args(sys.argv[2:] if estimate else None)
    if estimate and not dolu_metin(args.voice):
        parser.error("--voice boş olamaz")
    return episode(args, estimate)


if __name__ == "__main__":
    raise SystemExit(calistir(main))
