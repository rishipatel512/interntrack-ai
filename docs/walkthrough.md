# Follow one match through the code

## 1. Start with a small example

Assume the résumé lists Python, React.js, AWS and Git. The posting asks for Python, React, Amazon Web Services, Docker and Kubernetes. Expect three matches and two gaps. The score is 60%.

## 2. Trace the request

In [Matcher.tsx](../frontend/src/Matcher.tsx), JobForm keeps the description in React state. The import control passes a file through FormData to POST /jobs/import. The endpoint extracts UTF-8 or document text and returns it for review. Editing the text clears an outdated result.

Analyze sends JSON through [jobs.ts](../frontend/src/jobs.ts) to POST /match. Vite removes the /api prefix. In [main.py](../backend/main.py), FastAPI validates the input, looks up the active résumé and calls analyze. The sample request uses a fixed fictional résumé instead. It never replaces your profile.

## 3. Turn prose into sets

[skills.py](../backend/skills.py) normalizes whitespace and aliases. Boundaries distinguish JavaScript from Java and recognize punctuation in C++. A set makes repeated mentions count once. In [matching.py](../backend/matching.py) the core operation is small enough to reproduce by hand.

```python
known = {"Python", "React", "AWS", "Git"}
required = {"Python", "React", "AWS", "Docker", "Kubernetes"}
matched = required & known
missing = required - known
coverage = round(100 * len(matched) / len(required)) if required else None
```

The denominator is the posting's skill count. Extra résumé skills never hurt coverage. A role mentioning just Git can score 100% on that single skill. Read the count alongside the percentage.

## 4. Compare the ranking signals

- TF-IDF fits one vocabulary across the résumé and the comparison set. Cosine similarity uses the angle between sparse word vectors. A single-job result may change in a larger corpus because word rarity changes.
- MiniLM tokenizes documents into windows of 256 tokens with a 32-token overlap. ONNX produces 384 features per token. The code averages tokens, averages windows and divides by the vector length. The dot product of two unit vectors equals cosine similarity.
- Hybrid combines coverage, semantic similarity and TF-IDF with provisional weights of 60%, 30% and 10%. Negative semantic values contribute zero. Missing components drop out and the remaining weights are normalized. The hybrid index is for sorting, not a probability.

Try replacing one exact job phrase with a synonym, then compare how the signals move. This illustrates why a strong keyword score can coexist with a poor semantic match.

## 5. Persist the role

Save sends POST /applications for a new role or PATCH /applications/{id} for an existing one. SQLAlchemy writes the description, dates and status. The server derives the score from the current résumé each time it presents a role, so old percentages cannot survive a résumé change. GET /ranking compares all saved descriptions at once.

[Tools.tsx](../frontend/src/Tools.tsx) uses these results for ranking, recurring gaps and interview prompts. The Analytics view counts current statuses, not transitions between stages. Deadline alerts apply to Saved roles and interview reminders to Interview roles.

## 6. Check edge cases

Read [test_matching.py](../backend/test_matching.py) for no résumé, no detected skills, invalid files, changing résumés and the legacy SQLite upgrade. The tests build synthetic inputs. To expand the catalog, add a canonical name and aliases to skills.py and add a positive and negative example to test_resume.py.
