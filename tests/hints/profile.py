"""Compare complete short-lived workers on identical synthetic input, with wait4 RSS."""

import argparse
import json
import os
import statistics
import struct
import subprocess
import sys
import time
from pathlib import Path

from lab import BIN, LAB, library


def measure(worker, pcm, titles):
    argv = [str(worker), "ru"]
    if titles:
        header = json.dumps(
            dict(search=True, games=titles, words=[], strength=2), ensure_ascii=False
        ).encode()
        argv.append("--hints")
        pcm = struct.pack("<I", len(header)) + header + pcm
    start = time.perf_counter()
    with subprocess.Popen(argv, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL) as child:
        child.stdin.write(pcm)
        child.stdin.close()
        _, status, usage = os.wait4(child.pid, 0)
        child.returncode = os.waitstatus_to_exitcode(status)
        if child.returncode:
            raise RuntimeError(f"Worker exited with {child.returncode}")
    ms = 1000 * (time.perf_counter() - start)
    rss = usage.ru_maxrss / (1024**2 if sys.platform == "darwin" else 1024)
    return ms, rss


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--baseline", type=Path)
    parser.add_argument("--rounds", type=int, default=6)
    args = parser.parse_args()
    modes = [("off", BIN, []), ("24 games", BIN, library()), ("96 games", BIN, library(True))]
    if args.baseline:
        modes.insert(0, ("baseline", args.baseline, []))
    timings = {name: [] for name, *_ in modes}
    names = ["ru-game-00", "ru-game-01", "ru-control-00", "ru-extra-01"]
    for i in range(-1, args.rounds * len(names)):
        sample = LAB / "1.0" / (names[i % len(names)] + ".pcm")
        pcm = bytes(8000) + sample.read_bytes() + bytes(9600)
        for label, worker, titles in modes:
            result = measure(worker, pcm, titles)
            if i >= 0:
                timings[label].append(result)
        modes.append(modes.pop(0))
    for label, data in timings.items():
        ms, rss = zip(*data)
        print(
            f"{label} n={len(ms)} median={statistics.median(ms):.1f} ms "
            f"p95={sorted(ms)[int(.95 * len(ms))]:.1f} ms "
            f"median RSS={statistics.median(rss):.1f} MiB max={max(rss):.1f} MiB"
        )


if __name__ == "__main__":
    main()
