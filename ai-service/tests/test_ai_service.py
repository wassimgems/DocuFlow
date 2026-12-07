import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import app


client = app.test_client()


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    data = res.get_json()
    assert data["status"] == "ok"
    assert data["service"] == "docuflow-ai"


def test_extract_clauses_and_fields():
    draft = (
        "1. Scope & Deliverables: Contractor must deliver the onboarding portal module by the target end date.\n"
        "2. Payment Terms: Company will pay the agreed fee upon milestone approval. Please provide [Tax ID] and [Start Date].\n"
        "3. Confidentiality: Contractor agrees to keep all proprietary client information confidential."
    )
    res = client.post("/extract", json={"draftText": draft, "title": "Contractor Onboarding"})
    assert res.status_code == 200
    data = res.get_json()
    assert len(data["clauses"]) >= 3
    field_keys = {f["key"] for f in data["suggestedFields"]}
    assert "start_date" in field_keys
    assert "tax_id" in field_keys
    assert "terms_acknowledged" in field_keys


def test_summarize_includes_disclaimer():
    res = client.post(
        "/summarize",
        json={
            "title": "Vendor Onboarding Agreement",
            "description": "Collects vendor contact details and service terms.",
            "clauses": [
                {
                    "title": "Payment Terms",
                    "plainSummary": "Invoices are settled within 30 days.",
                    "category": "payment",
                    "isKeyObligation": True,
                }
            ],
            "fields": [{"key": "full_name", "label": "Full Name", "required": True}],
        },
    )
    assert res.status_code == 200
    data = res.get_json()
    assert "does not constitute formal legal advice" in data["disclaimer"]
    assert len(data["cards"]) >= 2


def test_validate_detects_missing_and_invalid_fields():
    fields = [
        {"key": "full_name", "label": "Full Name", "type": "text", "required": True},
        {"key": "email", "label": "Email Address", "type": "email", "required": True},
        {"key": "start_date", "label": "Start Date", "type": "date", "required": True},
        {"key": "terms_acknowledged", "label": "Acknowledge Terms", "type": "checkbox", "required": True},
    ]
    res = client.post(
        "/validate",
        json={
            "fields": fields,
            "responses": {"full_name": "Karim Benali", "email": "not-an-email"},
        },
    )
    assert res.status_code == 200
    data = res.get_json()
    assert data["isComplete"] is False
    missing_keys = {item["key"] for item in data["missingFields"]}
    error_keys = {item["key"] for item in data["formatErrors"]}
    assert "start_date" in missing_keys
    assert "terms_acknowledged" in missing_keys
    assert "email" in error_keys
