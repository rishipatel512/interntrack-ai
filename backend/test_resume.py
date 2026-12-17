from io import BytesIO
from zipfile import ZipFile

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject
from sqlalchemy import create_engine

import main
from skills import detect_skills


def sample_pdf(
    text="Alex Example - Python, JavaScript, FastAPI, Docker, SQL and AWS", locked=False
):
    writer = PdfWriter()
    page = writer.add_blank_page(width=612, height=792)
    font = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
        }
    )
    page[NameObject("/Resources")] = DictionaryObject(
        {
            NameObject("/Font"): DictionaryObject(
                {NameObject("/F1"): writer._add_object(font)}
            )
        }
    )
    stream = DecodedStreamObject()
    stream.set_data(f"BT /F1 12 Tf 50 700 Td ({text}) Tj ET".encode())
    page[NameObject("/Contents")] = writer._add_object(stream)
    if locked:
        writer.encrypt("test")
    out = BytesIO()
    writer.write(out)
    return out.getvalue()


def sample_docx():
    out = BytesIO()
    with ZipFile(out, "w") as archive:
        archive.writestr(
            "[Content_Types].xml",
            """<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>""",
        )
        archive.writestr(
            "_rels/.rels",
            """<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>""",
        )
        archive.writestr(
            "word/document.xml",
            """<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
          <w:body><w:p><w:r><w:t>Alex Example</w:t></w:r></w:p>
          <w:p><w:r><w:t>Software Engineering Intern</w:t></w:r></w:p>
          <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Type</w:t></w:r><w:r><w:t>Script, React.js, PostgreSQL, C++, Git, Kubernetes</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
          </w:body></w:document>""",
        )
    return out.getvalue()


@pytest.fixture
def app(tmp_path, monkeypatch):
    monkeypatch.setattr(
        main, "engine", create_engine(f"sqlite:///{tmp_path / 'resume.sqlite3'}")
    )
    return main.app


def test_resume_lifecycle(app):
    with TestClient(app) as client:
        before = client.get("/applications").json()
        assert client.get("/resume").json() is None
        pdf = client.post("/resume", files={"file": ("resume.PDF", sample_pdf())})
        assert pdf.status_code == 200
        assert "Alex Example" in pdf.json()["text"]
        assert pdf.json()["skills"]["Languages"] == ["JavaScript", "Python", "SQL"]
        docx = client.post("/resume", files={"file": ("cv.docx", sample_docx())})
        assert docx.status_code == 200
        assert "TypeScript" in docx.json()["text"]
        assert docx.json()["skills"]["Web & mobile"] == ["React"]
    with TestClient(app) as client:
        assert client.get("/resume").json() == docx.json()
        assert client.delete("/resume").status_code == 204
        assert client.get("/resume").json() is None
        assert client.get("/applications").json() == before


@pytest.mark.parametrize(
    "name,data,code",
    [
        ("old.doc", b"old", 415),
        ("bad.docx", b"not a Word document", 422),
        ("empty.pdf", b"", 422),
        ("wrong.pdf", sample_docx(), 422),
        ("blank.pdf", sample_pdf(""), 422),
        ("locked.pdf", sample_pdf(locked=True), 422),
        ("big.pdf", b"X" * (main.MAX_BYTES + 1), 413),
    ],
    ids=["old", "corrupt", "empty", "mislabeled", "scan", "encrypted", "oversized"],
)
def test_failed_replacement(app, name, data, code):
    with TestClient(app) as client:
        saved = client.post(
            "/resume", files={"file": ("resume.pdf", sample_pdf())}
        ).json()
        assert client.post("/resume", files={"file": (name, data)}).status_code == code
        assert client.get("/resume").json() == saved


def test_skill_boundaries_and_aliases():
    result = detect_skills(
        "JavaScript C++ C# Node.js MySQL GitHub react.js REACT sklearn K8s"
    )
    assert result["Languages"] == ["C#", "C++", "JavaScript"]
    assert result["Web & mobile"] == ["Node.js", "React"]
    assert result["Cloud & tools"] == ["GitHub", "Kubernetes"]
    assert "scikit-learn" in result["Data & machine learning"]
    assert detect_skills("I go to school and take a rest.") == {}
