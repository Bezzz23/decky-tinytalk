"""Reproducible, offline development comparison. Never record speech or publish audio."""

import argparse
import array
import base64
import csv
import json
from pathlib import Path
import re
import statistics
import struct
import subprocess
import time

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
LAB = ROOT / "engine/target/hint-lab"
BIN = ROOT / "engine/target/release/tinytalk"


def table(name):
    with (HERE / name).open(encoding="utf-8") as file:
        return list(csv.reader(file, delimiter="\t"))


GAMES = table("games.tsv")
CONTROLS = table("controls.tsv")


def examples(challenge=False):
    games = table("other.tsv") if challenge else GAMES
    controls = table("negative.tsv") if challenge else CONTROLS
    for lang, column in [("ru", 1), ("en", 2)]:
        for index, row in enumerate(games):
            yield f"{lang}-game-{index:02}", lang, row[column], row[0]
        for index, row in enumerate(controls):
            yield f"{lang}-control-{index:02}", lang, row[column - 1], ""
    if challenge:
        return
    for index, (lang, phrase, expected) in enumerate(
        [
            ("ru", "Запусти Витчер три", "Witcher 3"),
            ("ru", "Хочу поиграть в Витчер три", "Witcher 3"),
            ("ru", "Открой игру Элден ринг", "Elden Ring"),
            ("ru", "Найди Киберпанк", "Cyberpunk"),
            ("ru", "Ведьмак три", "Ведьмак три"),
            ("ru", "Поиграем в доту вечером", "доту"),
            ("en", "The Witcher three", "Witcher 3"),
            ("en", "Launch Elden Ring please", "Elden Ring"),
        ]
    ):
        yield f"{lang}-extra-{index:02}", lang, phrase, expected


def synthesize(dest, rate, challenge):
    cases = list(examples(challenge))
    locales = {"ru": "ru-RU", "en": "en-US"}
    lines = "".join(f"{locales[lang]}\t{phrase}\n" for _, lang, phrase, _ in cases)
    output = subprocess.run(
        ["swift", HERE / "synthesize.swift", str(rate)],
        input=lines,
        text=True,
        capture_output=True,
        timeout=200,
    )
    if output.returncode:
        raise RuntimeError(f"Synthesis failed ({output.returncode}): {output.stderr[:350]}")
    for (name, *_), line in zip(cases, output.stdout.splitlines(), strict=True):
        hz, encoded = line.split("\t")
        audio = array.array("f", base64.b64decode(encoded))
        ratio = int(hz) / 16000
        samples = array.array(
            "h",
            (
                int(max(-1, min(1, audio[int(i * ratio)])) * 32767)
                for i in range(int(len(audio) / ratio))
            ),
        )
        (dest / f"{name}.pcm").write_bytes(samples.tobytes())
    print(f"Generated {len(cases)} local test clips")


def recognize(worker, lang, pcm, config, mode="hints"):
    command = [str(worker), lang]
    if config:
        command.append("--" + mode)
        header = json.dumps(config, ensure_ascii=False).encode()
        pcm = struct.pack("<I", len(header)) + header + pcm
    t0 = time.monotonic()
    run = subprocess.run(command, input=pcm, capture_output=True, check=True, timeout=25)
    return run.stdout.decode().strip(), round(1000 * (time.monotonic() - t0), 1)


def norm(value):
    return "".join(re.findall(r"[a-zа-яё0-9]", value.lower()))


def library(challenge=False):
    names = [g[0] for g in GAMES]
    if challenge:
        names += [g[0] for g in table("other.tsv")]
        names += [
            "Portal",
            "Control",
            "Rust",
            "Inside",
            "It Takes Two",
            "Life is Strange",
            "Stray",
            "Prey",
            "Journey",
            "The Witcher® 3: Wild Hunt",
            "Hunt",
            "The Forest",
            "The Bridge",
            "The Room",
            "Undertale",
            "DayZ",
            "Sea of Thieves",
            "DOOM",
            "Mass Effect",
            "Fable",
            "Grounded",
            "Helldivers 2",
            "Death Stranding",
            "Road 96",
            "The Last of Us",
            "Satisfactory",
            "Rocket League",
            "Forza Horizon 5",
            "Watch Dogs",
            "Fall Guys",
            "War Thunder",
            "World of Tanks",
            "Manor Lords",
            "Super Meat Boy",
            "Mirror's Edge",
            "Battlefield 1",
            "The Outer Worlds",
            "Rain World",
            "A Way Out",
            "Don't Starve",
            "Call of Duty",
            "Team Fortress 2",
            "Far Cry 4",
            "Apex Legends",
            "Sons of the Forest",
            "The Witness",
            "A Short Hike",
            "Borderlands 2",
            "Firewatch",
            "The Stanley Parable",
            "Max Payne",
            "Just Cause 3",
            "Project Zomboid",
            "Human Fall Flat",
            "OneShot",
            "Oxygen Not Included",
            "Left 4 Dead 2",
            "Batman: Arkham City",
            "Battle Brothers",
            "Shadow of the Tomb Raider",
        ]
        assert len(names) == 96
    return names


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--synthesize", action="store_true")
    parser.add_argument("--worker", type=Path, default=BIN)
    parser.add_argument("--rate", type=float, default=1.0)
    parser.add_argument("--match", default="")
    parser.add_argument(
        "--challenge", action="store_true", help="unseen titles, confusable phrases, full library"
    )
    parser.add_argument("--hold", action="store_true", help="250 ms before speech and 300 ms after")
    parser.add_argument("--lang", choices=["ru", "en", "uk", "auto"])
    parser.add_argument("--config", type=Path)
    parser.add_argument("--mode", choices=["hints", "bias-only", "format-only"], default="hints")
    parser.add_argument("--strength", type=int, choices=range(4), default=0)
    parser.add_argument(
        "--spoken", action="store_true", help="add the Russian readings as personal aliases"
    )
    parser.add_argument("--save", type=Path)
    parser.add_argument("--compare", type=Path)
    args = parser.parse_args()
    dest = LAB / (("challenge-" if args.challenge else "") + str(args.rate))
    dest.mkdir(parents=True, exist_ok=True)
    if args.synthesize:
        synthesize(dest, args.rate, args.challenge)
        return
    config = None
    if args.strength:
        config = dict(strength=args.strength, search=True, games=library(args.challenge), words=[])
        if args.spoken:
            config["words"] = [
                f"{title} = {reading}"
                for title, reading, _ in (table("other.tsv") if args.challenge else GAMES)
            ]
    if args.config:
        config = json.loads(args.config.read_text())
    previous = json.loads(args.compare.read_text()) if args.compare else {}
    output, hits, timings, changes = {}, {}, [], []
    for name, lang, phrase, title in examples(args.challenge):
        if not re.search(args.match, name):
            continue
        pcm = (dest / f"{name}.pcm").read_bytes()
        if args.hold:
            pcm = bytes(8000) + pcm + bytes(9600)
        text, ms = recognize(args.worker, args.lang or lang, pcm, config, args.mode)
        output[name] = dict(text=text, ms=ms)
        timings.append(ms)
        if "-game-" in name:
            hits.setdefault(lang, []).append(norm(title) == norm(text))
        old = previous.get(name, {}).get("text")
        if old is None or old != text:
            print(f"{name} {phrase} | {old or ''} -> {text}", flush=True)
            if old is not None and "-control-" in name:
                changes.append(name)
    if args.save:
        args.save.write_text(json.dumps(output, indent=2, ensure_ascii=False))
    if not output:
        parser.error("No clips matched")
    print("Title matches", {k: (sum(v), len(v)) for k, v in hits.items()})
    print("Changed controls", changes, "median wall ms", statistics.median(timings))
    if (
        args.compare
        and not config
        and any(previous[n]["text"] != v["text"] for n, v in output.items())
    ):
        raise SystemExit("Unhinted output changed")


if __name__ == "__main__":
    main()
