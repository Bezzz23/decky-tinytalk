"""Decky backend. Keep audio in pipes and release the default source on every exit."""
import asyncio
import json
import os
from pathlib import Path
from contextlib import suppress

import decky

LIMIT = 30
# An independent deadline also covers sudden loss of the plugin process.
RECORDER = ["/usr/bin/timeout", "-k", "1", "31", "/usr/bin/pw-cat",
            "--record", "--raw", "--rate", "16000", "--channels", "1",
            "--format", "s16", "-"]
ENGINE = [str(Path(decky.DECKY_PLUGIN_DIR) / "bin" / "tinytalk")]


def hint_header(config):
    """Keep the original PCM-only path for empty or malformed settings."""
    if not isinstance(config, dict):
        return b""
    strength, search = config.get("strength"), config.get("search")
    games, words = config.get("games"), config.get("words")
    if (type(strength) is not int or strength not in (1, 2, 3)
            or not isinstance(search, bool)
            or not isinstance(games, list) or len(games) > 96
            or not isinstance(words, list) or len(words) > 32
            or not (games or words)):
        return b""
    if any(not isinstance(s, str) or not 1 <= len(s) <= 80 or not s.strip()
           or any(ord(c) < 32 or 127 <= ord(c) < 160 for c in s)
           for s in games + words):
        return b""
    if any(w.count("=") > 1 or any(not part.strip() for part in w.split("="))
           for w in words):
        return b""

    # Preserve personal terms first. Very long multi-byte names may leave
    # room for fewer library games. Never truncate a name in the middle.
    try:
        def encode(titles):
            return json.dumps(dict(strength=strength, search=search, games=titles, words=words),
                              ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        header = encode(games)
        if len(header) > 32768:
            remaining = 32768 - len(encode([]))
            kept = []
            for name in games:
                remaining -= len(json.dumps(name, ensure_ascii=False).encode()) + 1
                if remaining < 0:
                    break
                kept.append(name)
            header = encode(kept)
        return len(header).to_bytes(4, "little") + header
    except UnicodeError:
        return b""


async def spawn(argv):
    env = os.environ.copy()
    env["LD_LIBRARY_PATH"] = env.pop("LD_LIBRARY_PATH_ORIG", "")
    env["XDG_RUNTIME_DIR"] = env.get("XDG_RUNTIME_DIR") or f"/run/user/{os.getuid()}"
    return await asyncio.create_subprocess_exec(
        *argv, env=env, stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL)


async def stop(proc):
    if proc.returncode is None:
        with suppress(ProcessLookupError):
            proc.terminate()
        try:
            await asyncio.wait_for(proc.wait(), 1)
        except asyncio.TimeoutError:
            with suppress(ProcessLookupError):
                proc.kill()
            await proc.wait()


class Plugin:
    async def _main(self):
        self.lock = asyncio.Lock()
        self.rec = None

    async def start(self):
        async with self.lock:
            if self.rec:
                return "busy"
            try:
                self.rec = await spawn(RECORDER)
            except OSError:
                return "mic"
            self.audio = asyncio.create_task(self.rec.communicate())
            self.timer = asyncio.create_task(self._expire(self.rec))
            return "ok"

    async def _expire(self, rec):
        await asyncio.sleep(LIMIT)
        async with self.lock:
            if self.rec is rec:
                await self._take()

    async def _take(self):
        rec, self.rec = self.rec, None
        if self.timer is not asyncio.current_task():
            self.timer.cancel()
        audio, self.audio = self.audio, None
        await stop(rec)
        return (await audio)[0]

    async def finish(self, language: str, hints=None):
        async with self.lock:
            if not self.rec:
                return {"error": "expired"}
            failed = self.rec.returncode is not None
            pcm = await self._take()
            if failed or not pcm:
                return {"error": "mic"}
            if len(pcm) < 6400 or language not in ("en", "ru", "uk", "auto"):
                return {"error": "short"}
            try:
                header = hint_header(hints)
                argv = [*ENGINE, language]
                if header:
                    argv.append("--hints")
                engine = await spawn(argv)
                try:
                    output, _ = await asyncio.wait_for(engine.communicate(header + pcm), 20)
                finally:
                    await stop(engine)
                if engine.returncode:
                    return {"error": "engine"}
                text = output.decode().strip()
                return {"text": text} if text else {"error": "silent"}
            except (OSError, asyncio.TimeoutError, UnicodeError):
                return {"error": "engine"}

    async def cancel(self):
        async with self.lock:
            if self.rec:
                await self._take()

    async def _unload(self):
        await self.cancel()
