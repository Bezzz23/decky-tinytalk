"""Read one synthetic Decky finish call from stdin, run the real backend and host worker."""

import asyncio
import json
import sys
import types

from lab import BIN, LAB, ROOT

sys.path.insert(0, str(ROOT))
sys.modules["decky"] = types.SimpleNamespace(DECKY_PLUGIN_DIR=".")
import main


async def run():
    # Simulate the PipeWire process. Only this public fixture can be read.
    fixture = LAB / "1.0" / "ru-game-00.pcm"
    main.RECORDER = [
        sys.executable,
        "-c",
        """
import sys, time
from pathlib import Path
sys.stdout.buffer.write(bytes(8000)+Path(sys.argv[1]).read_bytes()+bytes(9600))
sys.stdout.buffer.flush()
time.sleep(3)
""",
        str(fixture),
    ]
    main.ENGINE = [str(BIN)]
    plugin = main.Plugin()
    await plugin._main()
    try:
        assert await plugin.start() == "ok"
        await asyncio.sleep(0.2)
        return await plugin.finish(*json.load(sys.stdin))
    finally:
        await plugin._unload()


if __name__ == "__main__":
    print(json.dumps(asyncio.run(run()), ensure_ascii=False))
