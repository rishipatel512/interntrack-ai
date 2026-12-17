import re
from io import BytesIO
from zipfile import ZipFile

from defusedxml import ElementTree
from fastapi import HTTPException
from pypdf import PdfReader

MAX_BYTES = 5 * 1024 * 1024
MAX_TEXT = 100_000


def pdf_text(data: bytes) -> str:
    if not data.startswith(b"%PDF-"):
        raise HTTPException(422, "This file does not appear to be a PDF.")
    reader = PdfReader(BytesIO(data))
    if reader.is_encrypted:
        raise HTTPException(422, "Save an unlocked copy of this PDF and try again.")
    if len(reader.pages) > 20:
        raise HTTPException(413, "Use a résumé with 20 PDF pages or fewer.")
    return "\n\n".join(page.extract_text() for page in reader.pages)


def docx_text(data: bytes) -> str:
    # DOCX is a ZIP package. Read just the relevant XML in memory, including tables.
    lines = []
    with ZipFile(BytesIO(data)) as archive:
        names = archive.namelist()
        if "word/document.xml" not in names or "[Content_Types].xml" not in names:
            raise HTTPException(422, "This file does not appear to be a DOCX.")
        parts = sorted(n for n in names if re.fullmatch(r"word/header\d+\.xml", n))
        parts.append("word/document.xml")
        parts.extend(
            sorted(n for n in names if re.fullmatch(r"word/footer\d+\.xml", n))
        )
        if (
            len(names) > 2000
            or sum(archive.getinfo(n).file_size for n in parts) > 8 * 1024 * 1024
        ):
            raise HTTPException(
                413, "This Word document is too complex. Try exporting it as PDF."
            )
        for part in parts:
            root = ElementTree.fromstring(archive.read(part), forbid_dtd=True)
            if root.tag not in {
                f"{{{ns}}}{tag}"
                for ns in (
                    "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
                    "http://purl.oclc.org/ooxml/wordprocessingml/main",
                )
                for tag in ("document", "hdr", "ftr")
            }:
                raise HTTPException(
                    422, "Invalid Word document. Export it as DOCX and try again."
                )
            namespace = root.tag.split("}")[0] + "}"
            for node in root.iter():
                tag = node.tag
                if tag == namespace + "t":
                    lines.append(node.text or "")
                elif tag in {namespace + "br", namespace + "p", namespace + "cr"}:
                    lines.append("\n")
                elif tag == namespace + "tab":
                    lines.append("\t")
    return "".join(lines)


def extract_text(filename: str, data: bytes) -> str:
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Choose a file up to 5 MB.")
    if not data:
        raise HTTPException(422, "This file is empty.")
    try:
        if filename.lower().endswith(".pdf"):
            text = pdf_text(data)
        elif filename.lower().endswith(".docx"):
            text = docx_text(data)
        else:
            raise HTTPException(415, "Choose a PDF or DOCX file.")
    except HTTPException:
        raise
    except Exception as error:
        # Parsers raise a variety of errors for malformed files. Keep document contents private.
        raise HTTPException(
            422, "Could not read this file. Export a new PDF or DOCX and try again."
        ) from error
    text = text.replace("\x00", "").strip()
    if not any(c.isalnum() for c in text):
        raise HTTPException(
            422,
            "No readable text found. For a scan, run OCR first or upload a text-based file.",
        )
    if len(text) > MAX_TEXT:
        raise HTTPException(413, "Use a résumé under 100,000 characters.")
    return text
