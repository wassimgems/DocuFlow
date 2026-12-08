import os
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from pydantic import ValidationError
from schemas import ExtractRequest, SummarizeRequest, ValidateRequest
from services.llm_client import run_extraction, run_summarization, run_validation

load_dotenv()

app = Flask(__name__)
CORS(app)


@app.get("/")
@app.get("/health")
def health():
    return (
        jsonify(
            {
                "status": "ok",
                "service": "docuflow-ai",
                "provider": os.getenv("LLM_PROVIDER", "heuristic"),
            }
        ),
        200,
    )


@app.post("/extract")
def extract():
    payload = request.get_json(silent=True) or {}
    try:
        req_model = ExtractRequest.model_validate(payload)
    except ValidationError as exc:
        return jsonify({"error": "Invalid extraction request", "details": exc.errors()}), 400

    result = run_extraction(req_model)
    return jsonify(result.model_dump()), 200


@app.post("/summarize")
def summarize():
    payload = request.get_json(silent=True) or {}
    try:
        req_model = SummarizeRequest.model_validate(payload)
    except ValidationError as exc:
        return jsonify({"error": "Invalid summarize request", "details": exc.errors()}), 400

    result = run_summarization(req_model)
    return jsonify(result.model_dump()), 200


@app.post("/validate")
def validate():
    payload = request.get_json(silent=True) or {}
    try:
        req_model = ValidateRequest.model_validate(payload)
    except ValidationError as exc:
        return jsonify({"error": "Invalid validation request", "details": exc.errors()}), 400

    result = run_validation(req_model)
    return jsonify(result.model_dump()), 200


if __name__ == "__main__":
    port = int(os.getenv("PORT", 5001))
    app.run(host="0.0.0.0", port=port, debug=os.getenv("FLASK_ENV") == "development")
