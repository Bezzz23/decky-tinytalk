"""Optional local smoke test of actual worker stdin, silence and full-size requests."""

import array
import json
import os
import random
import struct
import subprocess

from unittest.mock import patch

from lab import BIN, LAB, library, recognize


def check():
    rng = random.Random(32)
    signals = {
        "silence": bytes(32000),
        "quiet noise": array.array("h", (rng.randint(-90, 90) for _ in range(24000))).tobytes(),
        "clicks": (bytes(6400) + b"\x00\x7f") * 6,
    }
    for signal, pcm in signals.items():
        for lang in ["ru", "en", "uk", "auto"]:
            request = dict(strength=3, search=True, words=["TinyTalk"], games=library(True))
            text, _ = recognize(BIN, lang, pcm, request)
            assert not text, (signal, lang, text)
    print("Silence, background noise and clicks returned no text")
    for data in [
        b"",
        bytes(4),
        struct.pack("<I", 32769),
        struct.pack("<I", 2) + b"{",
        struct.pack("<I", 2) + b"{}" + bytes(6400),
    ]:
        run = subprocess.run([BIN, "ru", "--hints"], input=data, capture_output=True, timeout=5)
        assert run.returncode != 0 and not run.stdout
    header = json.dumps(dict(strength=2, search=True, words=[], games=library())).encode()
    for data in [b"", b"x", bytes(32000 * 31 + 2)]:
        run = subprocess.run(
            [BIN, "en", "--hints"],
            input=struct.pack("<I", len(header)) + header + data,
            capture_output=True,
            timeout=5,
        )
        assert run.returncode != 0 and not run.stdout
    print("Malformed headers, empty, odd and oversized PCM rejected")
    fixture = LAB / "1.0" / "ru-game-00.pcm"
    if fixture.exists():
        pcm = bytes(8000) + fixture.read_bytes() + bytes(9600)
        empty = dict(strength=2, search=True, games=[], words=[])
        old, _ = recognize(BIN, "ru", pcm, None)
        assert recognize(BIN, "ru", pcm, empty)[0] == old
        for hints in [
            dict(empty, games=["The Witcher® 3: Wild Hunt"]),
            dict(empty, words=["Witcher 3 = Витчер три"]),
        ]:
            assert recognize(BIN, "ru", pcm, hints)[0] == "Witcher 3"
            assert recognize(BIN, "auto", pcm, hints)[0] == "Witcher 3"
        # Tiny differences between vector and scalar kernels can flip the best
        # language. The supplied spoken form should win in either case.
        with patch.dict(os.environ, {"TINYASR_KERNEL": "scalar", "TINYASR_INT8": "scalar"}):
            personal = dict(empty, words=["Witcher 3 = Витчер три"])
            assert recognize(BIN, "auto", pcm, personal)[0] == "Witcher 3"
        print("Full Steam title, personal pronunciation, language selection and empty list passed")
        audio = (pcm * 32)[: 32000 * 30]
        config = dict(empty, games=library(True), words=[f"Term {i}" for i in range(32)])
        text, ms = recognize(BIN, "ru", audio, config)
        assert text
        print(f"30s input and 128 hints completed in {ms} ms on this host")


if __name__ == "__main__":
    check()
