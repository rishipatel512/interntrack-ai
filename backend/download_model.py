"""Download only the pinned tokenizer and ONNX weights, with checksum verification."""

import hashlib
from pathlib import Path
from urllib.request import urlopen

MODELS = Path(__file__).with_name("models")
BASE = "https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/1110a243fdf4706b3f48f1d95db1a4f5529b4d41/"
FILES = {
    "onnx/model.onnx": "6fd5d72fe4589f189f8ebc006442dbb529bb7ce38f8082112682524616046452",
    "tokenizer.json": "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037",
}
if __name__ == "__main__":
    MODELS.mkdir(exist_ok=True)
    for name, checksum in FILES.items():
        target = MODELS / Path(name).name
        if (
            target.exists()
            and hashlib.sha256(target.read_bytes()).hexdigest() == checksum
        ):
            continue
        with urlopen(BASE + name, timeout=120) as response:
            data = response.read()
        if hashlib.sha256(data).hexdigest() != checksum:
            raise ValueError(f"Unexpected checksum for {name}")
        target.write_bytes(data)
        print("Installed", target.name)
