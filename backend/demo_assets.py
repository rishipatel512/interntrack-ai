"""Assemble only public, pinned inference assets for the GitHub Pages build."""

import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

from download_model import BASE, FILES
from skills import CATALOG

frontend = Path(__file__).resolve().parents[1] / "frontend"
output = frontend / "dist"
catalog = json.loads((frontend / "src/demo/catalog.json").read_text())
if catalog != CATALOG:
    raise ValueError("Sync the public skill catalog with backend/skills.py")

assets = [
    ("tokenizer.json", "tokenizer.json", FILES["tokenizer.json"]),
    (
        "onnx/model_quint8_avx2.onnx",
        "minilm.onnx",
        "b941bf19f1f1283680f449fa6a7336bb5600bdcd5f84d10ddc5cd72218a0fd21",
    ),
]
for source, name, digest in assets:
    with urlopen(BASE + source, timeout=120) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Unexpected checksum for {source}")
    (output / name).write_bytes(data)

modules = frontend / "node_modules"
apache = (modules / "pdfjs-dist/LICENSE").read_text()
mit = (modules / "fflate/LICENSE").read_text()
(output / "notices.txt").write_text(
    "MiniLM model and tokenizer from sentence-transformers/all-MiniLM-L6-v2\n"
    + BASE
    + "\nPDF.js and Hugging Face tokenizers\n"
    + apache
    + "\nfflate\n"
    + mit
    + "\nONNX Runtime Web\n"
    + "MIT License\nCopyright (c) Microsoft Corporation\n\nPermission is hereby"
    + mit.split("Permission is hereby", 1)[1]
)
