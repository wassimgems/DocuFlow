import re
from typing import Any, Dict, List, Tuple
from schemas import (
    ClauseCategory,
    ExtractedClause,
    ExtractResponse,
    FieldIssue,
    FormFieldSchema,
    SummarizeResponse,
    SummaryCard,
    ValidateResponse,
)

LEGAL_DISCLAIMER = (
    "This plain-language summary is provided to aid understanding and does not "
    "constitute formal legal advice or certified legal interpretation."
)

CATEGORY_KEYWORDS: List[Tuple[ClauseCategory, List[str], str]] = [
    ("payment", ["payment", "fee", "invoice", "compensation", "rate", "salary", "amount", "mad", "usd", "eur", "pay"], "Payment & Compensation"),
    ("confidentiality", ["confidential", "nda", "non-disclosure", "proprietary", "privacy", "data protection", "09-08", "secret"], "Confidentiality & Data Protection"),
    ("deliverables", ["deliverable", "scope", "milestone", "service", "work", "project", "timeline", "deadline"], "Scope & Deliverables"),
    ("termination", ["terminate", "termination", "cancel", "notice", "expire", "duration", "term"], "Term & Termination"),
    ("liability", ["liability", "indemnify", "warranty", "dispute", "governing law", "compliance"], "Liability & Responsibilities"),
]

FIELD_PATTERNS: List[Tuple[str, str, str, str, str, str]] = [
    # (pattern_regex, key, label, type, placeholder, helper)
    (r"\b(full\s+name|contractor\s+name|signer\s+name|applicant\s+name|party\s+name|name)\b", "full_name", "Full Name", "text", "e.g., Karim Benali", "Enter the full legal name of the respondent or signer."),
    (r"\b(email|e-mail|contact\s+email)\b", "email", "Email Address", "email", "name@example.com", "Provide a valid email address for notifications and approval updates."),
    (r"\b(phone|telephone|mobile)\b", "phone_number", "Phone Number", "text", "+212 600-000000", "Provide an active contact phone number."),
    (r"\b(company|organization|entity|vendor\s+name|business\s+name)\b", "organization_name", "Organization / Company Name", "text", "e.g., Atlas Tech SARL", "Enter your registered organization or business name."),
    (r"\b(tax\s+id|ice|tin|vat|registration\s+number)\b", "tax_id", "Tax / Registration ID", "text", "e.g., TAX-001234", "Enter your tax or business registration identifier."),
    (r"\b(start\s+date|commencement\s+date|effective\s+date)\b", "start_date", "Start Date", "date", "YYYY-MM-DD", "Select the expected start or effective date."),
    (r"\b(end\s+date|completion\s+date|deadline|due\s+date)\b", "end_date", "End / Target Date", "date", "YYYY-MM-DD", "Select the expected completion or deadline date."),
    (r"\b(project\s+scope|scope\s+of\s+work|deliverables|services\s+description|description)\b", "project_scope", "Project Scope & Deliverables", "textarea", "Describe the deliverables and milestones...", "Summarize the agreed scope, deliverables, or intake details."),
    (r"\b(fee|amount|rate|budget|compensation|price|payment\s+amount)\b", "compensation_amount", "Compensation / Fee Amount", "number", "e.g., 5000", "Enter the agreed numeric fee or amount."),
    (r"\b(address|location|city|country)\b", "address", "Address", "text", "Street, City, Country", "Provide the correspondence address."),
]


def _detect_category(text: str) -> Tuple[ClauseCategory, str]:
    lowered = text.lower()
    for category, keywords, default_title in CATEGORY_KEYWORDS:
        if any(kw in lowered for kw in keywords):
            return category, default_title
    return "general", "General Terms"


def _simplify_clause(text: str, category: ClauseCategory) -> str:
    clean = re.sub(r"\s+", " ", text).strip()
    sentences = re.split(r"(?<=[.!?])\s+", clean)
    lead = sentences[0] if sentences else clean
    if len(lead) > 190:
        lead = lead[:187].rstrip() + "..."
    prefix_map = {
        "payment": "Payment expectation: ",
        "confidentiality": "Privacy & confidentiality rule: ",
        "deliverables": "Work & delivery expectation: ",
        "termination": "Cancellation & duration rule: ",
        "liability": "Responsibility & compliance note: ",
        "general": "Key point: ",
    }
    return f"{prefix_map[category]}{lead}"


def _split_sections(draft_text: str) -> List[Tuple[str, str]]:
    """Split draft text into (heading, body) sections without fabricating terms."""
    lines = [line.strip() for line in draft_text.splitlines()]
    blocks: List[Tuple[str, str]] = []
    current_title = ""
    current_lines: List[str] = []

    heading_regex = re.compile(r"^(?:\d+[\.\)]\s+|Section\s+\d+[:.\-]?\s+|Clause\s+\d+[:.\-]?\s+|#+\s+)(.+)$", re.IGNORECASE)

    for line in lines:
        if not line:
            if current_lines:
                blocks.append((current_title, " ".join(current_lines).strip()))
                current_title = ""
                current_lines = []
            continue

        match = heading_regex.match(line)
        is_short_heading = line.endswith(":") and len(line) <= 70
        if match or is_short_heading:
            if current_lines:
                blocks.append((current_title, " ".join(current_lines).strip()))
                current_lines = []
            raw_heading = (match.group(1) if match else line.rstrip(":")).strip()
            # Handle inline "Heading: Body text" on the same line
            if match and ":" in raw_heading:
                head_part, rest_part = raw_heading.split(":", 1)
                if len(head_part.strip()) <= 70 and rest_part.strip():
                    current_title = head_part.strip()
                    current_lines.append(rest_part.strip())
                    continue
            current_title = raw_heading
        else:
            current_lines.append(line)

    if current_lines:
        blocks.append((current_title, " ".join(current_lines).strip()))

    # If the document was a single paragraph, split by sentences into readable blocks
    if len(blocks) <= 1 and draft_text.strip():
        paragraphs = [p.strip() for p in re.split(r"\n\s*\n", draft_text.strip()) if p.strip()]
        if len(paragraphs) > 1:
            return [("", p) for p in paragraphs]
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", draft_text.strip()) if len(s.strip()) > 15]
        if len(sentences) > 1:
            grouped: List[Tuple[str, str]] = []
            for idx in range(0, len(sentences), 2):
                grouped.append(("", " ".join(sentences[idx:idx + 2])))
            return grouped

    return [(t, b) for t, b in blocks if b]


def extract_from_draft(draft_text: str) -> ExtractResponse:
    sections = _split_sections(draft_text)
    clauses: List[ExtractedClause] = []

    for idx, (raw_title, body) in enumerate(sections[:12], start=1):
        category, default_title = _detect_category(f"{raw_title} {body}")
        title = raw_title if raw_title else default_title
        is_obligation = bool(
            re.search(r"\b(must|shall|required|agree|acknowledge|confirm|deliver|pay|maintain)\b", body, re.IGNORECASE)
        )
        clauses.append(
            ExtractedClause(
                clauseKey=f"clause_{idx}",
                title=title[:100],
                originalText=body[:1200],
                plainSummary=_simplify_clause(body, category),
                category=category,
                isKeyObligation=is_obligation,
            )
        )

    # Extract candidate fields strictly grounded in text cues
    suggested_fields: List[FormFieldSchema] = []
    seen_keys = set()
    lowered_draft = draft_text.lower()

    for pattern, key, label, ftype, placeholder, helper in FIELD_PATTERNS:
        if re.search(pattern, lowered_draft, re.IGNORECASE) and key not in seen_keys:
            seen_keys.add(key)
            suggested_fields.append(
                FormFieldSchema(
                    key=key,
                    label=label,
                    type=ftype,  # type: ignore[arg-type]
                    required=True,
                    placeholder=placeholder,
                    helperText=helper,
                )
            )

    # Also detect explicit bracketed placeholders like [Company Name] or {{start_date}}
    bracket_matches = re.findall(r"(?:\[([A-Za-z0-9 _/\-]{2,40})\]|\{\{([A-Za-z0-9 _\-]{2,40})\}\})", draft_text)
    for m1, m2 in bracket_matches:
        raw_label = (m1 or m2).strip()
        slug = re.sub(r"[^a-z0-9]+", "_", raw_label.lower()).strip("_")
        if not slug or slug in seen_keys:
            continue
        seen_keys.add(slug)
        inferred_type = "date" if "date" in slug else "email" if "email" in slug else "number" if any(w in slug for w in ["amount", "fee", "price", "count"]) else "text"
        suggested_fields.append(
            FormFieldSchema(
                key=slug,
                label=raw_label.title(),
                type=inferred_type,  # type: ignore[arg-type]
                required=True,
                placeholder=f"Enter {raw_label.lower()}",
                helperText=f"Detected placeholder [{raw_label}] in draft.",
            )
        )

    # Always include acknowledgement checkbox if agreement/terms/consent/confirm appear
    if re.search(r"\b(agree|agreement|consent|acknowledge|terms|confirm|declaration)\b", lowered_draft):
        if "terms_acknowledged" not in seen_keys:
            suggested_fields.append(
                FormFieldSchema(
                    key="terms_acknowledged",
                    label="I have read and acknowledge the agreement terms",
                    type="checkbox",
                    required=True,
                    helperText="Required confirmation before submitting.",
                )
            )

    warnings: List[str] = []
    if not suggested_fields:
        warnings.append("No explicit input fields were detected in the draft. You can add fields manually before publishing.")
    if not clauses:
        warnings.append("Draft text was too short to segment into distinct clauses.")

    return ExtractResponse(
        source="heuristic",
        clauses=clauses,
        suggestedFields=suggested_fields,
        warnings=warnings,
    )


def summarize_template(
    title: str,
    description: str,
    clauses: List[Dict[str, Any]],
    fields: List[Dict[str, Any]],
) -> SummarizeResponse:
    cards: List[SummaryCard] = []

    overview_text = description.strip() if description and description.strip() else (
        f"{title} collects structured information and confirmations before review and approval."
    )
    cards.append(
        SummaryCard(
            cardId="card_overview",
            title="What This Document Covers",
            summary=overview_text,
            cardType="info",
            highlights=[f"Document: {title}", f"Total form fields: {len(fields)}"],
        )
    )

    for idx, clause in enumerate(clauses[:6], start=1):
        c_title = str(clause.get("title") or f"Section {idx}")
        c_plain = str(clause.get("plainSummary") or clause.get("originalText") or "").strip()
        if not c_plain:
            continue
        is_key = bool(clause.get("isKeyObligation", True))
        cards.append(
            SummaryCard(
                cardId=f"card_clause_{idx}",
                title=c_title,
                summary=c_plain[:320],
                cardType="obligation" if is_key else "key_term",
                highlights=[f"Category: {clause.get('category', 'general')}"],
            )
        )

    required_labels = [str(f.get("label") or f.get("key")) for f in fields if f.get("required", True)]
    optional_labels = [str(f.get("label") or f.get("key")) for f in fields if not f.get("required", True)]

    if required_labels:
        cards.append(
            SummaryCard(
                cardId="card_required_inputs",
                title="Required Before You Submit",
                summary=(
                    "Please make sure all mandatory fields are filled accurately. "
                    "Incomplete submissions stay in Draft until all required items are completed."
                ),
                cardType="requirement",
                highlights=required_labels[:8],
            )
        )

    if optional_labels:
        cards.append(
            SummaryCard(
                cardId="card_optional_inputs",
                title="Optional / Additional Details",
                summary="These fields provide helpful context but are not mandatory for submission.",
                cardType="info",
                highlights=optional_labels[:6],
            )
        )

    return SummarizeResponse(
        source="heuristic",
        disclaimer=LEGAL_DISCLAIMER,
        cards=cards,
    )


def _is_field_active(field: FormFieldSchema, responses: Dict[str, Any]) -> bool:
    if not field.conditionalOn:
        return True
    dep_val = responses.get(field.conditionalOn.fieldKey)
    return dep_val == field.conditionalOn.equals


def _is_empty(value: Any, ftype: str) -> bool:
    if value is None:
        return True
    if ftype == "checkbox":
        return value is not True
    if isinstance(value, str):
        return value.strip() == ""
    if isinstance(value, (list, dict)):
        return len(value) == 0
    return False


def validate_submission(
    fields: List[FormFieldSchema],
    responses: Dict[str, Any],
) -> ValidateResponse:
    missing_fields: List[FieldIssue] = []
    format_errors: List[FieldIssue] = []
    clarity_suggestions: List[str] = []

    active_required_count = 0
    satisfied_required_count = 0

    for field in fields:
        if not _is_field_active(field, responses):
            continue

        val = responses.get(field.key)
        is_missing = _is_empty(val, field.type)

        if field.required:
            active_required_count += 1
            if is_missing:
                prompt = (
                    f"Please confirm '{field.label}' before submitting."
                    if field.type == "checkbox"
                    else f"Please fill in '{field.label}'."
                )
                if field.helperText:
                    prompt = f"{prompt} ({field.helperText})"
                missing_fields.append(
                    FieldIssue(
                        key=field.key,
                        label=field.label,
                        reason="Required field is missing or unchecked",
                        prompt=prompt,
                    )
                )
                continue
            satisfied_required_count += 1

        if is_missing:
            continue

        # Deterministic format checks
        if field.type == "email":
            if not isinstance(val, str) or not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", val.strip()):
                format_errors.append(
                    FieldIssue(
                        key=field.key,
                        label=field.label,
                        reason="Invalid email address format",
                        prompt=f"Enter a valid email address for '{field.label}' (e.g., name@domain.com).",
                    )
                )
        elif field.type == "date":
            if not isinstance(val, str) or not re.match(r"^\d{4}-\d{2}-\d{2}$", val.strip()):
                format_errors.append(
                    FieldIssue(
                        key=field.key,
                        label=field.label,
                        reason="Date must use YYYY-MM-DD format",
                        prompt=f"Select or enter a valid date (YYYY-MM-DD) for '{field.label}'.",
                    )
                )
        elif field.type == "number":
            try:
                num = float(val)
                if num < 0:
                    format_errors.append(
                        FieldIssue(
                            key=field.key,
                            label=field.label,
                            reason="Numeric value cannot be negative",
                            prompt=f"Enter a non-negative number for '{field.label}'.",
                        )
                    )
            except (TypeError, ValueError):
                format_errors.append(
                    FieldIssue(
                        key=field.key,
                        label=field.label,
                        reason="Value must be a valid number",
                        prompt=f"Enter a valid numeric value for '{field.label}'.",
                    )
                )
        elif field.type == "select" and field.options:
            if str(val) not in field.options:
                format_errors.append(
                    FieldIssue(
                        key=field.key,
                        label=field.label,
                        reason="Selected value is not in allowed options",
                        prompt=f"Choose one of: {', '.join(field.options)}.",
                    )
                )
        elif field.type == "textarea" and isinstance(val, str) and len(val.strip()) < 10:
            clarity_suggestions.append(
                f"'{field.label}' is quite brief; adding more detail may speed up reviewer approval."
            )

    total_checks = max(active_required_count, 1)
    penalty = len(format_errors)
    score_raw = int(round(((satisfied_required_count - min(penalty, satisfied_required_count)) / total_checks) * 100))
    completeness_score = max(0, min(100, score_raw))
    if active_required_count == 0 and not format_errors:
        completeness_score = 100

    is_complete = len(missing_fields) == 0 and len(format_errors) == 0

    return ValidateResponse(
        source="heuristic",
        isComplete=is_complete,
        completenessScore=completeness_score,
        missingFields=missing_fields,
        formatErrors=format_errors,
        claritySuggestions=clarity_suggestions,
    )
