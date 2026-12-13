
import json
from pathlib import Path

from aiowebostv import WebOsClient

from config import TV_IP


KEY_FILE = Path(__file__).resolve().parent.parent / ".tv_credentials.json"


class TVConnection:
    def __init__(self):
        self.client = None
        self.connected = False

    def load_client_key(self):
        if not KEY_FILE.exists():
            return None

        data = json.loads(KEY_FILE.read_text(encoding="utf-8"))
        return data.get("client_key")

    def save_client_key(self):
        data = {
            "client_key": self.client.client_key
        }

        KEY_FILE.write_text(
            json.dumps(data, indent=4),
            encoding="utf-8"
        )

    async def connect(self):
        client_key = self.load_client_key()

        self.client = WebOsClient(
            TV_IP,
            client_key
        )

        await self.client.connect()

        self.save_client_key()
        self.connected = True

        print(f"[TV] Connected to {TV_IP}")

    async def disconnect(self):
        if self.client:
            await self.client.disconnect()

        self.connected = False

    async def send_button(self, button):
        if not self.connected:
            raise RuntimeError("TV is not connected")

        await self.client.button(button)


tv = TVConnection()
