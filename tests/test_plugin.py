import asyncio
import sys
import types
import unittest
from unittest.mock import patch

sys.modules["decky"] = types.SimpleNamespace(DECKY_PLUGIN_DIR=".")
import main


class Capture(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.p = main.Plugin()
        await self.p._main()
        fake = [sys.executable, "-c", "import time,os;os.write(1,b'x'*16000);time.sleep(5)"]
        swap = patch.object(main, "RECORDER", fake)
        swap.start()
        self.addCleanup(swap.stop)

    async def asyncTearDown(self):
        await self.p._unload()

    async def test_release(self):
        with patch.object(main, "ENGINE", [sys.executable, "-c",
                "import sys;print('Привет' if sys.stdin.buffer.read() else '')"]):
            self.assertEqual(await self.p.start(), "ok")
            self.assertEqual(await self.p.start(), "busy")
            await asyncio.sleep(.2)
            self.assertEqual(await self.p.finish("ru"), {"text": "Привет"})
            self.assertEqual(await self.p.finish("ru"), {"error": "expired"})

    async def test_timeout(self):
        with patch.object(main, "LIMIT", .15):
            await self.p.start()
            await asyncio.sleep(.4)
            self.assertIsNone(self.p.rec)
            self.assertEqual(await self.p.finish("en"), {"error": "expired"})

    async def test_missing(self):
        with patch.object(main, "RECORDER", ["/does/not/exist"]):
            self.assertEqual(await self.p.start(), "mic")
            self.assertIsNone(self.p.rec)

    async def test_cancel(self):
        await self.p.start()
        rec = self.p.rec
        await self.p._unload()
        self.assertIsNotNone(rec.returncode)
