import base64
import hmac
import os
from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException, Request, Response, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, with_config
from sqlalchemy import (
    JSON,
    Column,
    Date,
    Integer,
    MetaData,
    String,
    Table,
    create_engine,
    event,
    inspect,
    select,
)
from sqlalchemy import text as sql
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from typing_extensions import TypedDict

import coaching
from matching import analyze, coverage, skill_set
from resume_parser import MAX_BYTES, extract_text
from skills import detect_skills

Company = Annotated[str, Field(min_length=1, max_length=100)]
Position = Annotated[str, Field(min_length=1, max_length=150)]
Status = Literal[
    "Saved",
    "Applied",
    "Online Assessment",
    "Interview",
    "Offer",
    "Rejected",
    "Withdrawn",
]
validation = ConfigDict(str_strip_whitespace=True, extra="forbid")


Description = Annotated[str, Field(max_length=30000)]
Rating = Annotated[int, Field(ge=0, le=4)]


class ApplicationCreate(BaseModel):
    model_config = validation
    company: Company
    position: Position
    status: Status = "Saved"
    job_url: HttpUrl | None = None
    deadline: date | None = None
    interview_date: date | None = None
    job_description: Description = ""
    relevance: Rating | None = None


# PATCH accepts any subset of editable fields. Only URL and deadline can be cleared.
@with_config(validation)
class ApplicationPatch(TypedDict, total=False):
    company: Company
    position: Position
    status: Status
    job_url: HttpUrl | None
    deadline: date | None
    interview_date: date | None
    job_description: Description
    relevance: Rating | None


class Application(ApplicationCreate):
    id: int
    match_score: int | None = None


# Keep the database next to main.py regardless of the server's working directory.
database = Path(__file__).with_name("interntrack.sqlite3")
engine = create_engine(os.getenv("DATABASE_URL", f"sqlite:///{database}"))
metadata = MetaData()
applications = Table(
    "applications",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("company", String, nullable=False),
    Column("position", String, nullable=False),
    Column("status", String, nullable=False),
    Column("job_url", String),
    Column("deadline", Date),
    Column("match_score", Integer),
    Column("job_description", String, nullable=False, server_default=""),
    Column("interview_date", Date),
    Column("relevance", Integer),
)

# A single local profile. Only the parsed result is persisted.
resumes = Table(
    "resumes",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("filename", String, nullable=False),
    Column("text", String, nullable=False),
    Column("skills", JSON, nullable=False),
)


class Resume(BaseModel):
    filename: str
    text: str
    skills: dict[str, list[str]]


SAMPLES = [
    {
        "company": "Amazon",
        "position": "SDE Intern",
        "status": "Applied",
    },
    {
        "company": "NVIDIA",
        "position": "Software Engineering Intern",
        "status": "Saved",
    },
    {
        "company": "Microsoft",
        "position": "SWE Intern",
        "status": "Interview",
    },
    {
        "company": "Google",
        "position": "Software Engineering Intern",
        "status": "Applied",
    },
]


# Seed only when creating the table. Deleting every row should leave it empty.
@event.listens_for(applications, "after_create")
def add_samples(table, connection, **kwargs):
    if os.getenv("SEED_DEMO", "1") == "1":
        connection.execute(table.insert(), SAMPLES)


@asynccontextmanager
async def lifespan(app: FastAPI):
    metadata.create_all(engine)
    # Non-destructive upgrade for databases created by earlier versions.
    with engine.begin() as db:
        existing = {col["name"] for col in inspect(db).get_columns("applications")}
        columns = {
            "job_description": "TEXT NOT NULL DEFAULT ''",
            "interview_date": "DATE",
            "relevance": "INTEGER",
        }
        for column, definition in columns.items():
            if column not in existing:
                db.execute(
                    sql(f"ALTER TABLE applications ADD COLUMN {column} {definition}")
                )
    yield
    engine.dispose()


app = FastAPI(
    title="InternTrack AI",
    description="AI-Powered Internship Tracker",
    version="1.0.0",
    lifespan=lifespan,
)


@app.middleware("http")
async def private_workspace(request: Request, call_next):
    # Optional single-user HTTP Basic authentication for a private deployment.
    password = os.getenv("TRACKER_PASSWORD")
    if password:
        expected = b"Basic " + base64.b64encode(f"intern:{password}".encode())
        if not hmac.compare_digest(
            request.headers.get("authorization", "").encode(), expected
        ):
            return JSONResponse(
                {"detail": "Sign in required"},
                401,
                headers={"WWW-Authenticate": 'Basic realm="InternTrack"'},
            )
    if (
        request.method not in {"GET", "HEAD"}
        and request.headers.get("sec-fetch-site") == "cross-site"
    ):
        return JSONResponse({"detail": "Cross-site changes are disabled"}, 403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


def current_skills(db):
    resume = db.scalar(select(resumes.c.text).where(resumes.c.id == 1))
    return skill_set(resume) if resume else None


def present(row, known):
    # Always derive from the current profile, ignoring any old illustrative score.
    item = Application.model_validate(row)
    item.match_score = (
        coverage(known, skill_set(item.job_description))
        if item.job_description and known is not None
        else None
    )
    return item


@app.get("/")
def home():
    return {"message": "Welcome to InternTrack AI!"}


@app.get("/applications")
def get_applications() -> list[Application]:
    query = select(applications).order_by(applications.c.id.desc())
    with engine.connect() as db:
        known = current_skills(db)
        return [present(row, known) for row in db.execute(query).mappings()]


@app.post("/applications", status_code=201)
def create_application(application: ApplicationCreate) -> Application:
    values = application.model_dump()
    # SQLite stores the validated URL as text and handles dates through SQLAlchemy.
    if application.job_url:
        values["job_url"] = str(application.job_url)

    with engine.begin() as db:
        result = db.execute(applications.insert().values(**values))
        new_id = result.inserted_primary_key[0]

        return present(dict(id=new_id, **values), current_skills(db))


@app.patch("/applications/{application_id}")
def update_application(application_id: int, changes: ApplicationPatch) -> Application:
    if not changes:
        raise HTTPException(422, "Provide at least one field to update.")
    if changes.get("job_url"):
        changes["job_url"] = str(changes["job_url"])

    # RETURNING gives React the complete row, including fields omitted from the patch.
    query = (
        applications.update()
        .where(applications.c.id == application_id)
        .values(**changes)
        .returning(applications)
    )
    with engine.begin() as db:
        row = db.execute(query).mappings().one_or_none()
        if row is None:
            raise HTTPException(404, "Application not found.")
        return present(row, current_skills(db))


@app.delete("/applications/{application_id}", status_code=204)
def delete_application(application_id: int):
    query = applications.delete().where(applications.c.id == application_id)
    with engine.begin() as db:
        if db.execute(query).rowcount == 0:
            raise HTTPException(404, "Application not found.")


@app.get("/resume")
def get_resume(response: Response) -> Resume | None:
    response.headers["Cache-Control"] = "no-store"
    with engine.connect() as db:
        row = (
            db.execute(select(resumes).where(resumes.c.id == 1))
            .mappings()
            .one_or_none()
        )
        return Resume.model_validate(row) if row else None


@app.post("/resume")
def upload_resume(file: UploadFile, response: Response) -> Resume:
    response.headers["Cache-Control"] = "no-store"
    filename = (file.filename or "").replace("\\", "/").split("/")[-1]
    if len(filename) > 255:
        raise HTTPException(422, "Shorten the filename and try again.")
    text = extract_text(filename, file.file.read(MAX_BYTES + 1))
    resume = Resume(filename=filename, text=text, skills=detect_skills(text))

    # Parse first so a bad replacement never removes the previous résumé.
    values = resume.model_dump()
    insert = pg_insert if engine.dialect.name == "postgresql" else sqlite_insert
    query = insert(resumes).values(id=1, **values)
    with engine.begin() as db:
        db.execute(query.on_conflict_do_update(index_elements=["id"], set_=values))
    return resume


@app.delete("/resume", status_code=204)
def remove_resume():
    with engine.begin() as db:
        db.execute(resumes.delete().where(resumes.c.id == 1))


class MatchInput(BaseModel):
    model_config = validation
    job_description: str = Field(min_length=1, max_length=30000)
    demo: bool = False


DEMO_RESUME = "Sample candidate. Built a Python and FastAPI service with PostgreSQL and Docker. Developed a React dashboard with TypeScript and Git."


@app.post("/jobs/import")
def import_job(file: UploadFile):
    data = file.file.read(MAX_BYTES + 1)
    filename = file.filename or ""
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Choose a file up to 5 MB.")
    if filename.lower().endswith(".txt"):
        try:
            text = data.decode("utf-8-sig").strip()
        except UnicodeDecodeError as error:
            raise HTTPException(422, "Save plain text as UTF-8.") from error
    else:
        text = extract_text(filename, data)
    if not text or len(text) > 30000 or "\0" in text:
        raise HTTPException(
            422, "Choose a readable job description up to 30,000 characters."
        )
    return {"job_description": text}


@app.post("/match")
def match_job(payload: MatchInput):
    with engine.connect() as db:
        resume = (
            DEMO_RESUME
            if payload.demo
            else db.scalar(select(resumes.c.text).where(resumes.c.id == 1))
        )
    if not resume:
        raise HTTPException(409, "Upload a résumé first or try the sample.")
    result = analyze(resume, [payload.job_description])[0]
    return {
        **result,
        "demo_resume": DEMO_RESUME if payload.demo else None,
        "coaching": coaching.available() and not payload.demo,
    }


@app.post("/coach")
def coach(payload: coaching.CoachingInput):
    return coaching.coach(payload)


@app.get("/ranking")
def rank_jobs():
    with engine.connect() as db:
        resume = db.scalar(select(resumes.c.text).where(resumes.c.id == 1))
        rows = (
            db.execute(
                select(applications)
                .where(applications.c.job_description != "")
                .order_by(applications.c.id)
            )
            .mappings()
            .all()
        )
    if not resume:
        return {"has_resume": False, "results": []}
    scores = analyze(resume, [row.job_description for row in rows])
    return {
        "has_resume": True,
        "results": [{"id": row.id, **score} for row, score in zip(rows, scores)],
    }
