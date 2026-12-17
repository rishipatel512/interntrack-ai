import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

import main
from matching import MODELS, coverage, skill_set
from test_resume import sample_docx, sample_pdf


@pytest.fixture
def api(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'jobs.db'}")
    monkeypatch.setattr(main, "engine", engine)
    monkeypatch.delenv("TRACKER_PASSWORD", raising=False)
    with TestClient(main.app) as client:
        yield client


def test_known_and_missing():
    known = skill_set("C++ AWS React.js TypeScript")
    required = skill_set("Amazon Web Services, AWS, React, C++, Git")
    assert coverage(known, required) == 75
    assert required - known == {"Git"}
    assert coverage(known, set()) is None
    assert coverage(known, {"SQL"}) == 0


def test_import(api):
    for name, data in [
        ("jd.txt", b"Python"),
        ("jd.docx", sample_docx()),
        ("jd.pdf", sample_pdf()),
    ]:
        response = api.post("/jobs/import", files={"file": (name, data)})
        assert response.status_code == 200 and response.json()["job_description"]
    assert api.post("/jobs/import", files={"file": ("x.txt", b"")}).status_code == 422
    assert api.post("/jobs/import", files={"file": ("x.exe", b"x")}).status_code == 415


def test_match_and_rescore(api):
    post = {"job_description": "AWS, Python, FastAPI and Rust"}
    assert api.post("/match", json=post).status_code == 409
    assert api.post("/match", json={"job_description": "  "}).status_code == 422
    assert api.post("/match", json={**post, "demo": True}).json()["demo_resume"]
    assert api.get("/resume").json() is None
    role = api.post(
        "/applications", json={**post, "company": "Sample", "position": "Intern"}
    ).json()
    assert role["match_score"] is None
    api.post("/resume", files={"file": ("cv.pdf", sample_pdf())})
    result = api.post("/match", json=post).json()
    assert result["score"] == 75 and result["matched"] == ["AWS", "FastAPI", "Python"]
    assert result["missing"] == ["Rust"] and result["tfidf"] > 0
    if (MODELS / "model.onnx").exists():
        assert result["semantic"] > 0
    assert api.get("/applications").json()[0]["match_score"] == 75
    api.post("/resume", files={"file": ("cv.docx", sample_docx())})
    assert api.get("/applications").json()[0]["match_score"] == 0
    path = f"/applications/{role['id']}"
    updated = api.patch(
        path,
        json={
            "job_description": "C++ and React.js",
            "interview_date": "2027-01-01",
            "relevance": 4,
        },
    )
    assert updated.json()["match_score"] == 100
    assert api.get("/ranking").json()["results"][0]["score"] == 100
    api.delete("/resume")
    assert api.get("/applications").json()[0]["match_score"] is None


def test_upgrade(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    monkeypatch.setattr(main, "engine", engine)
    with engine.begin() as db:
        db.execute(
            text(
                "CREATE TABLE applications(id INTEGER PRIMARY KEY, company TEXT,position TEXT,status TEXT,deadline DATE,job_url TEXT,match_score INTEGER)"
            )
        )
        db.execute(
            text(
                "INSERT INTO applications VALUES(7,'Old','Intern','Applied',NULL,NULL,92)"
            )
        )
    with TestClient(main.app) as client:
        row = client.get("/applications").json()[0]
        assert (
            row["id"] == 7
            and row["match_score"] is None
            and row["job_description"] == ""
        )


def test_password(api, monkeypatch):
    monkeypatch.setenv("TRACKER_PASSWORD", "local-example")
    assert api.get("/applications").status_code == 401
    assert api.get("/applications", auth=("intern", "local-example")).status_code == 200


def test_coach_is_opt_in_and_only_sends_names(api, monkeypatch):
    import httpx

    import coaching

    payload = {"consent": True, "matched": ["Python"], "missing": ["AWS"]}
    monkeypatch.delenv("ENABLE_COACHING", raising=False)
    assert api.post("/coach", json=payload).status_code == 403
    for key, value in {
        "TRACKER_PASSWORD": "test",
        "ENABLE_COACHING": "1",
        "OPENAI_API_KEY": "mock",
        "OPENAI_MODEL": "mock",
    }.items():
        monkeypatch.setenv(key, value)

    def fake(url, **opts):
        assert opts["json"]["store"] is False
        assert (
            opts["json"]["input"]
            == "Skills in both documents: Python\nOnly in job: AWS"
        )
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={
                "output": [{"content": [{"type": "output_text", "text": "Practice"}]}]
            },
        )

    monkeypatch.setattr(coaching.httpx, "post", fake)
    auth = ("intern", "test")
    assert (
        api.post(
            "/coach", json={**payload, "missing": ["private"]}, auth=auth
        ).status_code
        == 422
    )
    assert (
        api.post("/coach", json={**payload, "consent": False}, auth=auth).status_code
        == 422
    )
    assert api.post("/coach", json=payload, auth=auth).json() == {"text": "Practice"}
