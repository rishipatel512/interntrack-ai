"""Explainable skill coverage, TF-IDF and local sentence embeddings."""

import logging
from functools import lru_cache
from threading import Lock

from download_model import MODELS
from skills import detect_skills

MODEL_LOCK = Lock()


def skill_set(text):
    return {item for group in detect_skills(text).values() for item in group}


def coverage(known, required):
    if known is None or not required:
        return None
    return round(100 * len(known & required) / len(required))


@lru_cache(maxsize=1)
def encoder():
    import onnxruntime as ort
    from tokenizers import Tokenizer

    ort.disable_telemetry_events()
    tokenizer = Tokenizer.from_file(str(MODELS / "tokenizer.json"))
    tokenizer.enable_truncation(max_length=256, stride=32)
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    session = ort.InferenceSession(
        str(MODELS / "model.onnx"), options, providers=["CPUExecutionProvider"]
    )
    return tokenizer, session


def embed(text):
    """Average overlapping windows of token embeddings, then normalize for cosine."""
    import numpy as np

    tokenizer, session = encoder()
    encoded = tokenizer.encode(text)
    vectors = []
    for window in [encoded, *encoded.overflowing]:
        inputs = {
            "input_ids": [window.ids],
            "attention_mask": [window.attention_mask],
            "token_type_ids": [window.type_ids],
        }
        feed = {
            x.name: np.array(inputs[x.name], dtype=np.int64)
            for x in session.get_inputs()
        }
        tokens = session.run(None, feed)[0][0]
        vectors.append(tokens.mean(axis=0))
    vector = np.mean(vectors, axis=0)
    return vector / max(float(np.linalg.norm(vector)), 1e-9)


def similarities(resume, jobs):
    """Fit TF-IDF once for the entire comparison set. Embeddings are optional."""
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity

    documents = [resume, *jobs]
    try:
        matrix = TfidfVectorizer(stop_words="english", sublinear_tf=True).fit_transform(
            documents
        )
        lexical = [
            round(float(x), 4) for x in cosine_similarity(matrix[0], matrix[1:])[0]
        ]
    except ValueError:  # Empty vocabulary
        lexical = [None] * len(jobs)
    semantic = [None] * len(jobs)
    if (MODELS / "model.onnx").exists() and (MODELS / "tokenizer.json").exists():
        try:
            with MODEL_LOCK:
                vector = embed(resume)
                semantic = [round(float(vector @ embed(job)), 4) for job in jobs]
        except Exception:  # noqa: BLE001 - preserve keyword mode if the optional runtime fails
            logging.getLogger(__name__).warning(
                "MiniLM unavailable. Check the local model installation."
            )
    return lexical, semantic


def analyze(resume, jobs):
    if not jobs:
        return []
    known = skill_set(resume)
    lexical, semantic = similarities(resume, jobs)
    results = []
    for text, tfidf, cosine in zip(jobs, lexical, semantic):
        required = skill_set(text)
        matched = sorted(required & known, key=str.casefold)
        missing = sorted(required - known, key=str.casefold)
        score = coverage(known, required)
        # Keep skill coverage separate from the experimental weighted ranking.
        weights = [
            (score, 0.6),
            (None if cosine is None else 100 * max(cosine, 0), 0.3),
            (None if tfidf is None else 100 * tfidf, 0.1),
        ]
        valid = [(s, w) for s, w in weights if s is not None]
        hybrid = (
            round(sum(s * w for s, w in valid) / sum(w for _, w in valid), 1)
            if valid
            else None
        )
        suggestions = []
        if matched:
            suggestions.append(
                f"Choose a project using {matched[0]}. Describe the problem, your contribution and a result you can verify."
            )
        if missing:
            suggestions.append(
                f"Check your experience with {', '.join(missing[:3])}. Add a concrete example only if you have used the technology. Otherwise treat it as a study topic."
            )
        if not required:
            suggestions.append(
                "No catalog skills were recognized. Compare the responsibilities with your project bullets directly."
            )
        results.append(
            {
                "score": score,
                "matched": matched,
                "missing": missing,
                "tfidf": tfidf,
                "semantic": cosine,
                "hybrid": hybrid,
                "suggestions": suggestions,
            }
        )
    return results
