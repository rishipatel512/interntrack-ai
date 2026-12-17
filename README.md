# InternTrack AI

**[Launch the interactive demo](https://rishipatel512.github.io/interntrack-ai/)** · No login or installation required.

Select a dashboard score to see skill gaps. Under **Rank jobs**, choose **MiniLM** to compare semantic and keyword rankings. Try changing a status, importing a sample document or practicing for an interview. **Reset demo** restores the examples.

A personal internship tracker that explains how well a résumé covers a job description. Import a posting, see which skills are mentioned in both documents, and compare roles using keywords and local sentence embeddings.

**Stack** · React, TypeScript, FastAPI, SQLAlchemy, SQLite or PostgreSQL, scikit-learn, MiniLM via ONNX Runtime, Docker Compose

## Try a match in a minute

Start the app below and choose **Job Matcher → Try sample**. The sample uses synthetic text and saves nothing.

| Job skills | Found in the sample résumé | Missing from its text | Skill match |
|---|---|---|---|
| Python, FastAPI, PostgreSQL, Docker, AWS, Kubernetes | Python, FastAPI, PostgreSQL, Docker | AWS, Kubernetes | **4 / 6 = 67%** |

Upload your own text-based PDF or DOCX under **My Résumé**. Paste job descriptions or import UTF-8 TXT, PDF or DOCX files. Enter a company and position to save. The optional job URL is a bookmark. It does not fetch a site.

- **Dashboard and Applications** — Create, edit, search, filter and delete records. Track deadlines, interview dates, rejections and offers.
- **Job Matcher and Rank jobs** — Inspect matching and missing skills, compare four rankers and record relevance judgments.
- **Interview prep** — Practice role-specific questions with short answer guides.
- **Analytics** — Review current stages and repeated skill gaps. Export reminders to a calendar or enable browser alerts.

## How the public demo works

The portfolio demo uses the React interface and a browser-only data layer in [frontend/src/demo](frontend/src/demo). Each page load starts with four illustrative jobs and a synthetic résumé. Files are read in memory with PDF.js or a DOCX text extractor. Use sample documents. Reloading or closing the tab discards edits. The demo has no shared database, external coaching, analytics trackers or system notifications. Calendar downloads remain on the device. GitHub Pages handles normal website requests.

Skill coverage uses the same catalog as the Python backend. Browser TF-IDF uses a shorter stop list. The optional [quantized MiniLM](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) and WebAssembly runtime load on demand in Rank jobs (about 38 MB). Scores can differ slightly from the local Python implementation. Hybrid rescales the other components until MiniLM runs.

On a push to main, [GitHub Actions](.github/workflows/checks.yml) runs the tests and builds, verifies public model checksums and publishes only the demo build directory. To preview the demo locally, run `npm ci`, `npm run build:demo`, then `npm run preview -- --mode demo` in frontend with Node 24 and Python 3.12 installed. Open the printed URL under `/interntrack-ai/`.

## Local setup

Use Python 3.12, [uv](https://docs.astral.sh/uv/), Node.js 24 and npm. Run these commands in separate terminals starting from the repository root.

**Backend**
```sh
cd backend
uv sync --frozen --python 3.12
uv run python download_model.py
uv run fastapi dev main.py
```

**Frontend**
```sh
cd frontend
npm ci
npm run dev
```

Open [InternTrack](http://localhost:5173) and [interactive API docs](http://localhost:8000/docs). Model setup downloads pinned [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) weights and tokenizer with SHA-256 checks. Skip it for keyword and TF-IDF only. Runtime inference uses the CPU. No API key is required.

The development database is backend/interntrack.sqlite3. Four illustrative roles are inserted when creating the table. Set SEED_DEMO=0 before first startup to start empty. The app keeps one active résumé and recalculates coverage when that résumé changes.

## Alternative local setup with PostgreSQL

With Docker Desktop running, create a private .env in the repository root. Choose distinct long random alphanumeric values for POSTGRES_PASSWORD and TRACKER_PASSWORD. Keep this file out of Git. Run `docker compose up --build`. Visit [the local container app](http://localhost:8080). Use **intern** and your TRACKER_PASSWORD for the API login. Run `docker compose down` to stop. PostgreSQL uses a named volume independent of the SQLite database. Switching setups does not migrate data.

## Matching and evaluation

[Read the code walkthrough](docs/walkthrough.md) or inspect [matching.py](backend/matching.py). The main score is the percentage of distinct recognized posting skills found in the résumé. A missing score means insufficient input. An explicit zero means the recognized sets do not overlap. Mentions include preferred skills. Coverage measures wording and cannot predict hiring outcomes or prove proficiency.

Run from backend after model setup with `uv run python evaluate.py`. The [fixture](ml/pilot.json) contains one synthetic résumé and twelve synthetic descriptions with illustrative 0–4 ratings. The [recorded run](ml/results.json) is a reproducibility check. It is too small to establish accuracy or generalization.

| Method | Precision@3 | NDCG@3 |
|---|---:|---:|
| Skill coverage | 0.667 | 0.797 |
| TF-IDF | 1.000 | 1.000 |
| MiniLM | 0.667 | 0.938 |
| Hybrid | 1.000 | 1.000 |

For a real evaluation, rate jobs before inspecting predictions, hold out jobs from weight selection, and keep personal data under the ignored ml/datasets directory. From backend run `uv run python evaluate.py ../ml/datasets/heldout.json 10` using the fixture format and at least 10 jobs. Precision counts ratings of 3 or 4 as relevant. NDCG accounts for order and graded judgments. Precision breaks ties by input order and NDCG averages ties. Missing scores sort last. The in-app rating view is exploratory because predictions are visible.

## Tests
```sh
cd backend
uv run ruff check .
uv run python -m pytest -q
cd ../frontend
npm run lint
npm run build
```

Tests use temporary databases. The GitHub Actions workflow runs backend tests, lint checks and the frontend build. It skips the model download. Local tests with weights also check semantic inference.

## Privacy and limits

- The FastAPI edition is a single-profile local app. Keep development servers on loopback. Optional HTTP Basic authentication protects the API when TRACKER_PASSWORD is set. Do not expose it on the open internet. There is no per-user isolation.
- The database includes extracted text and job details in plaintext. Uploaded files are parsed without saving originals. Keep the database and any personal data outside version control.
- Upload limits are 5 MB, 20 PDF pages and 30,000 characters per job. Image-only scans need OCR first. Skill extraction can miss unfamiliar names or include ambiguous terms.
- Browser reminders need permission and an open Dashboard or Analytics page. A calendar download contains one all-day event with a one-day alarm. Import it into a calendar that supports alerts. No email is sent.
- Suggestions and practice prompts work locally using the identified skills. Optional [OpenAI Responses API](https://developers.openai.com/api/docs/quickstart) coaching stays disabled unless the backend environment includes ENABLE_COACHING=1, TRACKER_PASSWORD, OPENAI_API_KEY and OPENAI_MODEL. It requires a separate confirmation and may incur API charges. Only recognized matched and missing skill names are sent with the coaching instructions. Do not place secrets in frontend configuration.
