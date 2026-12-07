from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


FieldType = Literal["text", "textarea", "email", "number", "date", "checkbox", "select"]
ClauseCategory = Literal[
    "payment", "confidentiality", "deliverables", "termination", "liability", "general"
]
CardType = Literal["key_term", "obligation", "requirement", "info"]


class ConditionalRule(BaseModel):
    fieldKey: str
    equals: Any


class ExtractedClause(BaseModel):
    clauseKey: str
    title: str
    originalText: str
    plainSummary: str
    category: ClauseCategory = "general"
    isKeyObligation: bool = True


class FormFieldSchema(BaseModel):
    key: str
    label: str
    type: FieldType = "text"
    required: bool = True
    placeholder: str = ""
    helperText: str = ""
    options: List[str] = Field(default_factory=list)
    conditionalOn: Optional[ConditionalRule] = None


class ExtractRequest(BaseModel):
    draftText: str = Field(..., min_length=10, max_length=50000)
    title: Optional[str] = None
    category: Optional[str] = None


class ExtractResponse(BaseModel):
    source: Literal["llm", "heuristic"]
    clauses: List[ExtractedClause]
    suggestedFields: List[FormFieldSchema]
    warnings: List[str] = Field(default_factory=list)


class SummarizeRequest(BaseModel):
    title: str = Field(..., min_length=1)
    description: Optional[str] = ""
    category: Optional[str] = ""
    clauses: List[Dict[str, Any]] = Field(default_factory=list)
    fields: List[Dict[str, Any]] = Field(default_factory=list)


class SummaryCard(BaseModel):
    cardId: str
    title: str
    summary: str
    cardType: CardType
    highlights: List[str] = Field(default_factory=list)


class SummarizeResponse(BaseModel):
    source: Literal["llm", "heuristic"]
    disclaimer: str
    cards: List[SummaryCard]


class ValidateRequest(BaseModel):
    fields: List[FormFieldSchema]
    responses: Dict[str, Any] = Field(default_factory=dict)
    clauses: List[Dict[str, Any]] = Field(default_factory=list)


class FieldIssue(BaseModel):
    key: str
    label: str
    reason: str
    prompt: str


class ValidateResponse(BaseModel):
    source: Literal["llm", "heuristic"]
    isComplete: bool
    completenessScore: int = Field(..., ge=0, le=100)
    missingFields: List[FieldIssue] = Field(default_factory=list)
    formatErrors: List[FieldIssue] = Field(default_factory=list)
    claritySuggestions: List[str] = Field(default_factory=list)
