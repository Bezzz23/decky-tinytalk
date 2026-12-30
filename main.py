"""Decky backend. Keep audio in pipes and release the default source on every exit."""
import asyncio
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
        await stop(rec)
        return (await self.audio)[0]

    async def finish(self, language: str):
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
                engine = await spawn([*ENGINE, language])
                try:
                    output, _ = await asyncio.wait_for(engine.communicate(pcm), 20)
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
