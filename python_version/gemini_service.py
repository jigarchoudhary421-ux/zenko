"""Gemini API service for FolioInk (Python port using google-genai)."""

from __future__ import annotations

import os
from typing import Literal, Optional

from google import genai
from google.genai import types
from pydantic import BaseModel, Field


MODEL_NAME = "gemini-4-hydrogen"


class NoteSection(BaseModel):
    id: str
    heading: str
    cue: str = Field(description="Short 2-5 word margin cue or question for Cornell layout.")
    bullets: list[str]
    highlight: Optional[str] = Field(default=None, description="Optional key formula or rule.")
    diagram_note: Optional[str] = Field(default=None, description="Optional simple text flow line.")


class ConceptCard(BaseModel):
    id: str
    term: str
    technical_definition: str
    plain_explanation: str
    everyday_analogy: str


class ConvertedNotebookPayload(BaseModel):
    title: str
    estimated_page_count: int = Field(ge=1, le=500)
    summary: str
    plain_english_summary: str
    key_takeaways: list[str]
    sections: list[NoteSection]
    concepts: list[ConceptCard]


class ExplainResponse(BaseModel):
    heading: str
    plain_explanation: str
    analogy: str
    step_by_step: list[str]
    margin_note: str


class SummaryRewriteResponse(BaseModel):
    plain_english_summary: str
    key_takeaways: list[str]


def _get_client() -> genai.Client:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY is not set. Add it to your environment or .env file."
        )
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(headers={"User-Agent": "aistudio-build"}),
    )


def convert_pdf_to_notes(
    file_name: str,
    pdf_bytes: bytes,
    difficulty_level: Literal["everyday", "student", "detailed"] = "student",
) -> ConvertedNotebookPayload:
    """Send a PDF directly to Gemini and receive structured handwritten-style notes."""
    level_label = {
        "everyday": "ultra-simple everyday language (avoid technical jargon)",
        "detailed": "thorough study-guide depth with clear plain-language definitions",
        "student": "clear student-friendly plain language",
    }.get(difficulty_level, "clear student-friendly plain language")

    prompt = "\n".join(
        [
            f'Read the attached PDF document ("{file_name[:160]}") thoroughly.',
            f"Convert its content into structured, authentic handwritten-style study notes written in {level_label}.",
            "Rules:",
            "1. Write concise, natural handwritten-style bullet points (like real pen-and-paper lecture notes).",
            "2. For each section, write a short 2-5 word Cornell margin cue or study question.",
            "3. Include a clear technical summary AND a warm, jargon-free plain-English summary.",
            "4. Extract 3 to 8 complex concepts or key terms and explain each in plain language with a relatable everyday analogy.",
            "5. Include optional short formula/key-rule highlights or simple text flow arrows when helpful.",
            "6. Stay strictly grounded in the uploaded PDF content.",
        ]
    )

    client = _get_client()
    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=[
            types.Part.from_bytes(data=pdf_bytes, mime_type="application/pdf"),
            prompt,
        ],
        config=types.GenerateContentConfig(
            thinking_config=types.ThinkingConfig(thinking_level="LOW"),
            response_mime_type="application/json",
            response_schema=ConvertedNotebookPayload,
        ),
    )

    return ConvertedNotebookPayload.model_validate_json(response.text or "{}")


def explain_concept(
    notebook_title: str,
    summary: str,
    question_or_concept: str,
    context_snippet: str = "",
    mode: Literal["plain", "analogy", "breakdown"] = "plain",
) -> ExplainResponse:
    """Explain a confusing concept from the notebook in plain language."""
    mode_instruction = {
        "analogy": "Focus heavily on a memorable, concrete everyday analogy.",
        "breakdown": "Break it down into 3 to 4 super small, logical building blocks.",
        "plain": "Explain it in warm, crystal-clear plain English as if helping a friend study.",
    }.get(mode, "Explain it in clear plain English.")

    parts = [
        f'Notebook: "{notebook_title[:160]}"',
        f"Document Summary: {summary[:1500]}",
    ]
    if context_snippet.strip():
        parts.append(f"Relevant Note Context: {context_snippet[:1500]}")
    parts.append(f'User wants to understand: "{question_or_concept[:500]}"')
    parts.append(
        f"Instruction: {mode_instruction} Keep margin_note concise (1-2 sentences) so it fits in a notebook margin."
    )

    client = _get_client()
    response = client.models.generate_content(
        model=MODEL_NAME,
        contents="\n\n".join(parts),
        config=types.GenerateContentConfig(
            thinking_config=types.ThinkingConfig(thinking_level="LOW"),
            response_mime_type="application/json",
            response_schema=ExplainResponse,
        ),
    )

    return ExplainResponse.model_validate_json(response.text or "{}")


def rewrite_summary(
    notebook_title: str,
    sections_text: str,
    tone: Literal["eli12", "executive", "flashcards"] = "eli12",
) -> SummaryRewriteResponse:
    """Rewrite a notebook's plain-English summary in a chosen study tone."""
    tone_guide = {
        "eli12": "Explain the entire notebook as if talking to a curious 12-year-old using zero academic jargon.",
        "executive": "Give a sharp, crystal-clear executive takeaway highlighting cause, effect, and key conclusions.",
        "flashcards": "Write 4 ultra-memorable Q&A style summary points to reinforce active recall.",
    }.get(tone, "Summarize clearly in plain English.")

    prompt = (
        f'Notebook: "{notebook_title[:160]}"\n\n'
        f"Notes:\n{sections_text[:6000]}\n\n"
        f"Task: {tone_guide}"
    )

    client = _get_client()
    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=prompt,
        config=types.GenerateContentConfig(
            thinking_config=types.ThinkingConfig(thinking_level="LOW"),
            response_mime_type="application/json",
            response_schema=SummaryRewriteResponse,
        ),
    )

    return SummaryRewriteResponse.model_validate_json(response.text or "{}")
