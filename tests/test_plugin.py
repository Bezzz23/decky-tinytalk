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

    async def test_hints_travel_only_in_stdin(self):
        fake = [sys.executable, "-c", """
import json, sys
assert sys.argv[1:] == ["ru", "--hints"]
stream = sys.stdin.buffer
length = int.from_bytes(stream.read(4), "little")
assert 0 < length <= 32768
conf = json.loads(stream.read(length))
assert conf == {"strength": 2, "search": True, "games": ["Witcher 3"], "words": ["TinyTalk = тайни ток"]}
assert stream.read() == b"x" * 16000
print("Witcher 3")
"""]
        with patch.object(main, "ENGINE", fake):
            await self.p.start()
            await asyncio.sleep(.2)
            result = await self.p.finish("ru", dict(strength=2, search=True,
                games=["Witcher 3"], words=["TinyTalk = тайни ток"]))
            self.assertEqual(result, {"text": "Witcher 3"})
            self.assertIsNone(self.p.audio)

    async def test_invalid_hints_use_old_worker_protocol(self):
        fake = [sys.executable, "-c", """
import sys
assert sys.argv[1:] == ["en"]
assert sys.stdin.buffer.read() == b"x" * 16000
print("Test")
"""]
        with patch.object(main, "ENGINE", fake):
            await self.p.start()
            await asyncio.sleep(.2)
            self.assertEqual(await self.p.finish("en", {"words": [123]}), {"text": "Test"})

    async def test_failed_worker_never_delivers_text(self):
        with patch.object(main, "ENGINE", [sys.executable, "-c", "print('wrong');exit(1)"]):
            await self.p.start()
            await asyncio.sleep(.2)
            result = await self.p.finish("uk", dict(search=False, strength=1, games=[], words=["Steam"]))
            self.assertEqual(result, {"error": "engine"})


class Hints(unittest.TestCase):
    def test_bounds_and_types(self):
        import json
        valid = dict(strength=2, search=True, games=["Witcher 3"], words=[])
        for bad in [None, [], {}, "text", dict(valid, words=[None]),
                    dict(valid, strength=True), dict(valid, search=1),
                    dict(valid, strength=0), dict(valid, strength=4),
                    dict(valid, games=[]), dict(valid, words=["bad\nname"]),
                    dict(valid, words=["\ud800"]), dict(valid, words=["="]),
                    dict(valid, games=["a"*81]), dict(valid, games=["Title"]*97),
                    dict(valid, words=["Title"]*33)]:
            self.assertEqual(main.hint_header(bad), b"")
        large = dict(valid, words=["Я"*80]*32, games=["𐐀"*80]*96)
        header = main.hint_header(large)
        self.assertEqual(len(header)-4, int.from_bytes(header[:4], "little"))
        self.assertLessEqual(len(header)-4, 32768)
        parsed = json.loads(header[4:])
        self.assertEqual(len(parsed["words"]), 32)
        self.assertLess(len(parsed["games"]), 96)
        self.assertTrue(parsed["games"])
