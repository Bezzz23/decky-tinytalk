"""Pack only runtime files and license notices, with pinned upstream models."""
import gzip
import json
import struct
from hashlib import sha256
from pathlib import Path
from subprocess import run
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

revision = "fe093cb214523821999dc66caca0a5ba0d87c07e"
hashes = {
    "en-ru-uk.tzf": "5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53",
    "silero_vad.onnx": "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13",
}


def model(name):
    cache = Path("engine/target") / (name + ".gz")
    if not cache.exists():
        url = f"https://raw.githubusercontent.com/dkaraush/tinyasr/{revision}/models/{cache.name}"
        run(["curl", "-fsSL", "--retry", "3", url, "-o", str(cache)], check=True)
    raw = cache.read_bytes()
    if sha256(raw).hexdigest() != hashes[name]:
        raise ValueError(f"Unverified model: remove {cache} and retry")
    return gzip.decompress(raw)


def put(archive, name, data, mode=0o644):
    entry = ZipInfo("TinyTalk/" + name)
    entry.create_system = 3
    entry.external_attr = (0o100000 | mode) << 16
    archive.writestr(entry, data, compress_type=ZIP_DEFLATED)


version = json.loads(Path("package.json").read_text())["version"]
out = Path(f"TinyTalk-v{version}.zip")
tmp = out.with_suffix(".tmp")
with ZipFile(tmp, "w") as archive:
    for name in ("plugin.json", "package.json", "main.py", "dist/index.js",
                 "LICENSE", "README.md", "README.ru.md", "assets/icon.png", "assets/banner.png",
                 "CONTRIBUTING.md", "CHANGELOG.md", "docs/recognition-hints.md",
                 "assets/Rust-notices.txt", "assets/Silero-MIT.txt", "assets/Voxtype-BSD.txt",
                 "assets/Template-BSD.txt", "assets/Decky-LGPL.txt"):
        put(archive, name, Path(name).read_bytes())
    binary = Path("engine/target/x86_64-unknown-linux-musl/release/tinytalk").read_bytes()
    if binary[:5] != b"\x7fELF\x02" or binary[18:20] != b"\x3e\x00":
        raise ValueError("Expected an x86-64 ELF")
    offset = struct.unpack_from("<Q", binary, 32)[0]
    entry_size, count = struct.unpack_from("<HH", binary, 54)
    if not count or any(struct.unpack_from("<I", binary, offset + i * entry_size)[0] == 3
                        for i in range(count)):
        raise ValueError("Expected a static worker without an ELF interpreter")
    for path in (Path.home(), Path.cwd()):
        if path != Path("/") and (str(path) + "/").encode() in binary:
            raise ValueError("Local build path found in release worker")
    put(archive, "bin/tinytalk", binary, 0o755)
    for name in hashes:
        put(archive, "bin/" + name, model(name))
with ZipFile(tmp) as archive:
    if archive.testzip() is not None:
        raise ValueError("ZIP verification failed")
tmp.replace(out)
out.with_suffix(".zip.sha256").write_text(f"{sha256(out.read_bytes()).hexdigest()}  {out.name}\n")
print(out)
