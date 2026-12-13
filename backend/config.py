import os
from dotenv import load_dotenv

load_dotenv()

TV_IP = os.getenv("TV_IP")

if not TV_IP:
    raise ValueError("TV_IP não configurado")
