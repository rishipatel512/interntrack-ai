"""Compare rankers on a labeled JSON file without storing any text or scores."""

import json
import sys
from pathlib import Path

import numpy as np
from sklearn.metrics import ndcg_score

from matching import analyze


def evaluate(dataset, k=3):
    jobs = dataset["jobs"]
    if len(jobs) < k or k < 1:
        raise ValueError("Choose a cutoff between one and the number of jobs.")
    labels = np.array([job["rating"] for job in jobs])
    if not np.isin(labels, [0, 1, 2, 3, 4]).all():
        raise ValueError("Rate each job from 0 through 4.")
    results = analyze(dataset["resume"], [job["text"] for job in jobs])
    metrics = {}
    for key in ("score", "tfidf", "semantic", "hybrid"):
        if all(row[key] is None for row in results):
            continue
        scores = np.array([row[key] if row[key] is not None else -2 for row in results])
        order = np.argsort(-scores, kind="stable")[:k]
        metrics[key] = {
            f"precision@{k}": round(float((labels[order] >= 3).mean()), 3),
            f"ndcg@{k}": round(float(ndcg_score([labels], [scores], k=k)), 3),
            "top": [jobs[i]["role"] for i in order],
        }
    return metrics


if __name__ == "__main__":
    path = (
        Path(sys.argv[1])
        if len(sys.argv) > 1
        else Path(__file__).parents[1] / "ml" / "pilot.json"
    )
    print(
        json.dumps(
            evaluate(
                json.loads(path.read_text()),
                int(sys.argv[2]) if len(sys.argv) > 2 else 3,
            ),
            indent=2,
        )
    )
