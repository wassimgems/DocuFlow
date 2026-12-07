import json
import os
from typing import Any, Dict, Optional
import requests
from pydantic import ValidationError
from schemas import (
    ExtractRequest,
    ExtractResponse,
    SummarizeRequest,
    SummarizeResponse,
    ValidateRequest,
    ValidateResponse,
)
from services.heuristic_engine import (
    extract_from_draft,
    summarize_template,
    validate_submission,
)


def _extract_json_block(raw_text: str) -> Optional[Dict[str, Any]]:
    text = raw_text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if len(lines) >= 3:
            text = "\n".join(lines[1:-1]).strip()
            if text.startswith("json"):
                text = text[4:].strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end > start:
            try:
                return json.loads(text[start : end + 1])
            except json.JSONDecodeError:
                return None
    return None


def _call_llm_json(prompt: str, timeout_seconds: int = 12) -> Optional[Dict[str, Any]]:
    provider = os.getenv("LLM_PROVIDER", "heuristic").lower().strip()
    if provider in ("", "heuristic"):
        return None

    try:
        if provider == "gemini":
            api_key = os.getenv("GEMINI_API_KEY", "").strip()
            if not api_key:
                return None
            model = os.getenv("LLM_MODEL", "gemini-2.0-flash").strip() or "gemini-2.0-flash"
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"responseMimeType": "application/json", "temperature": 0.1},
            }
            resp = requests.post(url, json=payload, timeout=timeout_seconds)
            resp.raise_for_status()
            data = resp.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            return _extract_json_block(text)

        if provider in ("groq", "openai"):
            api_key = os.getenv("GROQ_API_KEY" if provider == "groq" else "OPENAI_API_KEY", "").strip()
            if not api_key:
                return None
            base_url = (
                "https://api.groq.com/openai/v1/chat/completions"
                if provider == "groq"
                else "https://api.openai.com/v1/chat/completions"
            )
            default_model = "llama-3.1-8b-instant" if provider == "groq" else "gpt-4o-mini"
            model = os.getenv("LLM_MODEL", default_model).strip() or default_model
            headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
            payload = {
                "model": model,
                "temperature": 0.1,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": "You return strictly valid JSON matching the requested schema. Never invent terms not supported by the input."},
                    {"role": "user", "content": prompt},
                ],
            }
            resp = requests.post(base_url, headers=headers, json=payload, timeout=timeout_seconds)
            resp.raise_for_status()
            data = resp.json()
            text = data["choices"][0]["message"]["content"]
            return _extract_json_block(text)
    except Exception:
        return None

    return None


def run_extraction(req: ExtractRequest) -> ExtractResponse:
    prompt = (
        "Extract structured clauses and suggested form fields from the following agreement/form draft.\n"
        "Rules:\n"
        "1. Only extract clauses and fields grounded in the draft text; never fabricate terms.\n"
        "2. Return JSON with keys: source='llm', clauses (array of {clauseKey, title, originalText, plainSummary, category, isKeyObligation}), "
        "suggestedFields (array of {key, label, type, required, placeholder, helperText, options}), warnings (array of strings).\n"
        "3. category must be one of: payment, confidentiality, deliverables, termination, liability, general.\n"
        "4. type must be one of: text, textarea, email, number, date, checkbox, select.\n\n"
        f"Draft Title: {req.title or 'Untitled'}\nDraft Text:\n{req.draftText}"
    )
    llm_data = _call_llm_json(prompt)
    if llm_data:
        llm_data["source"] = "llm"
        try:
            return ExtractResponse.model_validate(llm_data)
        except ValidationError:
            pass
    return extract_from_draft(req.draftText)


def run_summarization(req: SummarizeRequest) -> SummarizeResponse:
    prompt = (
        "Generate concise plain-language summary cards for a signer reading this agreement/form.\n"
        "Rules:\n"
        "1. Never present the summary as formal legal advice.\n"
        "2. Distinguish key obligations/requirements from informational notes.\n"
        "3. Return JSON with keys: source='llm', disclaimer, cards (array of {cardId, title, summary, cardType, highlights}).\n"
        "4. cardType must be one of: key_term, obligation, requirement, info.\n\n"
        f"Title: {req.title}\nDescription: {req.description}\nClauses: {json.dumps(req.clauses)}\nFields: {json.dumps(req.fields)}"
    )
    llm_data = _call_llm_json(prompt)
    if llm_data:
        llm_data["source"] = "llm"
        try:
            return SummarizeResponse.model_validate(llm_data)
        except ValidationError:
            pass
    return summarize_template(req.title, req.description or "", req.clauses, req.fields)


def run_validation(req: ValidateRequest) -> ValidateResponse:
    # Deterministic validation is always executed first for reliability and accuracy
    deterministic = validate_submission(req.fields, req.responses)
    if not deterministic.isComplete:
        return deterministic

    # Optionally ask LLM for clarity suggestions only if all required fields pass deterministic checks
    prompt = (
        "Review these completed intake responses for clarity or completeness gaps without rejecting valid entries.\n"
        "Return JSON: {claritySuggestions: [string]}.\n"
        f"Fields: {json.dumps([f.model_dump() for f in req.fields])}\nResponses: {json.dumps(req.responses)}"
    )
    llm_data = _call_llm_json(prompt)
    if llm_data and isinstance(llm_data.get("claritySuggestions"), list):
        suggestions = [str(s) for s in llm_data["claritySuggestions"][:4] if str(s).strip()]
        return ValidateResponse(
            source="llm",
            isComplete=deterministic.isComplete,
            completenessScore=deterministic.completenessScore,
            missingFields=deterministic.missingFields,
            formatErrors=deterministic.formatErrors,
            claritySuggestions=suggestions or deterministic.claritySuggestions,
        )
    return deterministic
