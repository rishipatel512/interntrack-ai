import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

import main


@pytest.fixture
def app(tmp_path, monkeypatch):
    test_engine = create_engine(f"sqlite:///{tmp_path / 'test.sqlite3'}")
    monkeypatch.setattr(main, "engine", test_engine)
    return main.app


def test_create_and_restart(app):
    with TestClient(app) as client:
        initial = client.get("/applications").json()
        payload = {
            "company": "  Example  ",
            "position": "Data Intern",
            "status": "Applied",
            "job_url": "https://example.org/jobs/123",
            "deadline": "2027-02-28",
        }
        response = client.post("/applications", json=payload)
        assert response.status_code == 201
        saved = response.json()
        assert saved["company"] == "Example"
        assert saved["match_score"] is None
        assert saved["deadline"] == payload["deadline"]
        assert saved["job_url"] == payload["job_url"]
        assert saved["id"] not in [row["id"] for row in initial]

    with TestClient(app) as client:
        assert client.get("/applications").json() == [saved, *initial]


def test_optional_fields(app):
    with TestClient(app) as client:
        response = client.post(
            "/applications", json={"company": "Example", "position": "Intern"}
        )
        assert response.status_code == 201
        row = response.json()
        assert row["status"] == "Saved"
        assert row["job_url"] is None and row["deadline"] is None


@pytest.mark.parametrize(
    "invalid",
    [
        {"company": "   "},
        {"position": ""},
        {"status": "Unknown"},
        {"job_url": "javascript:alert(1)"},
        {"deadline": "2027-02-30"},
        {"id": 1},
        {"match_score": 99},
    ],
)
def test_invalid_fields_dont_create_rows(app, invalid):
    with TestClient(app) as client:
        initial = client.get("/applications").json()
        payload = {"company": "Example", "position": "Intern", **invalid}
        assert client.post("/applications", json=payload).status_code == 422
        assert client.get("/applications").json() == initial


def test_edit_status_and_clear_optional_fields(app):
    with TestClient(app) as client:
        first, *others = client.get("/applications").json()
        path = f"/applications/{first['id']}"
        changes = {
            "company": "Acme",
            "position": "Intern",
            "job_url": "https://example.org/intern",
            "deadline": "2027-01-25",
        }
        updated = client.patch(path, json=changes)
        assert updated.status_code == 200
        assert updated.json() == {**first, **changes}
        changed_status = client.patch(path, json={"status": "Offer"})
        assert changed_status.json() == {**updated.json(), "status": "Offer"}
        clear = {"deadline": None, "job_url": None}
        assert client.patch(path, json=clear).json() == {
            **changed_status.json(),
            **clear,
        }
    with TestClient(app) as client:
        assert client.get("/applications").json() == [
            {**changed_status.json(), **clear},
            *others,
        ]


@pytest.mark.parametrize(
    "invalid",
    [
        {},
        {"company": "  "},
        {"position": None},
        {"status": None},
        {"status": "Typo"},
        {"id": 2},
        {"match_score": 12},
        {"deadline": "bad"},
        {"company": "New", "job_url": "javascript:alert(1)"},
    ],
)
def test_invalid_patch_does_not_change_rows(app, invalid):
    with TestClient(app) as client:
        before = client.get("/applications").json()
        assert client.patch("/applications/1", json=invalid).status_code == 422
        assert client.get("/applications").json() == before


def test_delete_and_missing_id(app):
    with TestClient(app) as client:
        first, *others = client.get("/applications").json()
        path = f"/applications/{first['id']}"
        response = client.delete(path)
        assert response.status_code == 204 and not response.content
        assert client.delete(path).status_code == 404
        assert client.patch(path, json={"status": "Offer"}).status_code == 404
        assert client.get("/applications").json() == others
        for row in others:
            assert client.delete(f"/applications/{row['id']}").status_code == 204
    with TestClient(app) as client:
        assert client.get("/applications").json() == []
