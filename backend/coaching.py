"""Explicit, optional coaching. Only normalized names are allowed off device."""

import os
from typing import Literal

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict

from skills import CATALOG

SKILLS = {entry.split("|")[0] for group in CATALOG.values() for entry in group} | {
    "C",
    "R",
}


class CoachingInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    matched: list[str]
    missing: list[str]
    consent: Literal[True]


def available():
    return bool(
        os.getenv("ENABLE_COACHING") == "1"
        and os.getenv("OPENAI_API_KEY")
        and os.getenv("OPENAI_MODEL")
        and os.getenv("TRACKER_PASSWORD")
    )


def coach(request: CoachingInput):
    if not available():
        raise HTTPException(403, "Online coaching is disabled.")
    names = set(request.matched + request.missing)
    if not names or not names.issubset(SKILLS):
        raise HTTPException(422, "Expected known skill names only.")
    try:
        result = httpx.post(
            "https://api.openai.com/v1/responses",
            headers={"Authorization": "Bearer " + os.environ["OPENAI_API_KEY"]},
            json={
                "model": os.environ["OPENAI_MODEL"],
                "store": False,
                "instructions": "Give two concrete résumé suggestions, one study exercise for a gap if any, and three technical interview questions. Use plain text, under 180 words. Do not invent achievements or assume proficiency.",
                "input": "Skills in both documents: "
                + ", ".join(sorted(set(request.matched)))
                + "\nOnly in job: "
                + ", ".join(sorted(set(request.missing))),
                "max_output_tokens": 1000,
            },
            timeout=45,
        )
        output = result.raise_for_status().json()["output"]
        text = "\n".join(
            part["text"]
            for item in output
            for part in item.get("content", [])
            if part.get("type") == "output_text"
        ).strip()
        if text:
            return {"text": text}
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        pass
    raise HTTPException(
        502, "Coaching unavailable. Check your API settings before retrying."
    )
