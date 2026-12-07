"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Info,
  MessageSquare,
  Printer,
  Save,
  Send,
  ShieldAlert,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { ApiError, apiRequest } from "@/lib/api";
import {
  AuditLog,
  Submission,
  Template,
  TemplateField,
  ValidationResult,
} from "@/lib/types";

export default function SignerSubmissionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useAuth();
  const router = useRouter();

  const [submission, setSubmission] = useState<Submission | null>(null);
  const [template, setTemplate] = useState<Template | null>(null);
  const [responses, setResponses] = useState<Record<string, unknown>>({});
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [commentText, setCommentText] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace("/");
  }, [loading, user, router]);

  const loadData = async () => {
    try {
      const [subRes, auditRes] = await Promise.all([
        apiRequest<{ submission: Submission; template: Template }>(
          `/api/submissions/${id}`
        ),
        apiRequest<{ logs: AuditLog[] }>(`/api/submissions/${id}/audit`),
      ]);
      setSubmission(subRes.submission);
      setTemplate(subRes.template);
      setResponses(subRes.submission.responses || {});
      setValidation(subRes.submission.validationResult || null);
      setAuditLogs(auditRes.logs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load submission");
    }
  };

  useEffect(() => {
    if (user && id) loadData();
  }, [user, id]);

  const isFieldVisible = (field: TemplateField): boolean => {
    if (!field.conditionalOn || !field.conditionalOn.fieldKey) return true;
    return responses[field.conditionalOn.fieldKey] === field.conditionalOn.equals;
  };

  const handleFieldChange = (key: string, value: unknown) => {
    setResponses((prev) => ({ ...prev, [key]: value }));
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const res = await apiRequest<{ submission: Submission }>(
        `/api/submissions/${id}`,
        {
          method: "PUT",
          body: JSON.stringify({ responses }),
        }
      );
      setSubmission(res.submission);
      setValidation(res.submission.validationResult);
      setStatusMsg("Draft saved. All entered responses are preserved.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save draft");
    } finally {
      setSaving(false);
    }
  };

  const handleCheckMissingFields = async () => {
    setSaving(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const res = await apiRequest<{
        validationResult: ValidationResult;
        submission: Submission;
      }>(`/api/submissions/${id}/validate`, {
        method: "POST",
        body: JSON.stringify({ responses }),
      });
      setValidation(res.validationResult);
      setSubmission(res.submission);
      setStatusMsg(
        res.validationResult.isComplete
          ? "All required fields are complete and valid!"
          : "Missing or invalid fields highlighted below."
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Validation failed");
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const res = await apiRequest<{ submission: Submission }>(
        `/api/submissions/${id}/submit`,
        {
          method: "POST",
          body: JSON.stringify({ responses }),
        }
      );
      setSubmission(res.submission);
      setValidation(res.submission.validationResult);
      setStatusMsg("Agreement submitted successfully for review!");
      await loadData();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
        if (err.data.validationResult) {
          setValidation(err.data.validationResult as ValidationResult);
        }
        if (err.data.submission) {
          setSubmission(err.data.submission as Submission);
        }
      } else {
        setErrorMsg("Submission failed.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      const res = await apiRequest<{ submission: Submission }>(
        `/api/submissions/${id}/comments`,
        {
          method: "POST",
          body: JSON.stringify({ message: commentText, visibility: "public" }),
        }
      );
      setSubmission(res.submission);
      setCommentText("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to post comment");
    }
  };

  if (loading || !user || !submission || !template) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <div className="max-w-5xl mx-auto p-8 text-sm text-slate-500">
          {errorMsg || "Loading form and plain-language summary..."}
        </div>
      </div>
    );
  }

  const editable =
    submission.status === "Draft" || submission.status === "Action Required";

  const missingMap = new Map<string, string>();
  validation?.missingFields.forEach((m) => missingMap.set(m.key, m.prompt));
  validation?.formatErrors.forEach((f) => missingMap.set(f.key, f.prompt));

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/portal"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Signer Portal
          </Link>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="w-4 h-4" />
            Print / PDF Summary
          </button>
        </div>

        {/* Header Card */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold text-slate-900">
                {template.title}
              </h1>
              <StatusBadge status={submission.status} />
            </div>
            <p className="text-sm text-slate-600 mt-1">{template.description}</p>
          </div>
          <div className="text-xs text-slate-600 shrink-0">
            <div>
              Completeness:{" "}
              <strong className="text-slate-900">
                {validation?.completenessScore ?? 0}%
              </strong>
            </div>
            {submission.dueDate && (
              <div>
                Due: {new Date(submission.dueDate).toLocaleDateString()}
              </div>
            )}
          </div>
        </div>

        {submission.signerVisibleNotes && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
            <strong>Reviewer Note:</strong> {submission.signerVisibleNotes}
          </div>
        )}

        {errorMsg && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">{errorMsg}</p>
              {validation &&
                (validation.missingFields.length > 0 ||
                  validation.formatErrors.length > 0) && (
                  <ul className="mt-2 list-disc list-inside text-xs space-y-1">
                    {validation.missingFields.map((m) => (
                      <li key={m.key}>{m.prompt}</li>
                    ))}
                    {validation.formatErrors.map((f) => (
                      <li key={f.key}>{f.prompt}</li>
                    ))}
                  </ul>
                )}
            </div>
          </div>
        )}

        {statusMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {statusMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Plain-Language Summary Cards */}
          <aside className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Plain-Language Summary Cards
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Key obligations, terms, and required details broken down for
                  clarity.
                </p>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  {template.summaryDisclaimer ||
                    "This plain-language summary aids understanding and does not constitute formal legal advice."}
                </span>
              </div>

              <div className="space-y-3">
                {template.summaryCards.map((card) => (
                  <div
                    key={card.cardId}
                    className={`p-4 rounded-xl border ${
                      card.cardType === "obligation" ||
                      card.cardType === "requirement"
                        ? "bg-indigo-50/40 border-indigo-200"
                        : "bg-slate-50/70 border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {card.title}
                      </h3>
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                        {card.cardType.replace("_", " ")}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {card.summary}
                    </p>
                    {card.highlights && card.highlights.length > 0 && (
                      <ul className="mt-2 space-y-1 text-[11px] text-slate-600 list-disc list-inside">
                        {card.highlights.map((h, i) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Audit Timeline */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600" />
                Submission History &amp; Audit Timeline
              </h3>
              <div className="space-y-3">
                {auditLogs.map((log) => (
                  <div
                    key={log._id}
                    className="text-xs border-l-2 border-indigo-200 pl-3 py-0.5"
                  >
                    <p className="font-semibold text-slate-800">
                      {log.newStatus
                        ? `${log.previousStatus || "Start"} → ${log.newStatus}`
                        : log.action}
                    </p>
                    {log.notes && (
                      <p className="text-slate-600">{log.notes}</p>
                    )}
                    <p className="text-[11px] text-slate-400">
                      {log.performedByName} ({log.performedByRole}) •{" "}
                      {new Date(log.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </aside>

          {/* Form Fields & Validation */}
          <section className="lg:col-span-7 space-y-6">
            <form
              onSubmit={handleSubmitForm}
              className="bg-white rounded-xl border border-slate-200 p-6 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">
                  Intake Form &amp; Required Acknowledgements
                </h2>
                {!editable && (
                  <span className="text-xs text-slate-500">Read-only view</span>
                )}
              </div>

              {template.fields.filter(isFieldVisible).map((field) => {
                const val = responses[field.key];
                const issuePrompt = missingMap.get(field.key);

                return (
                  <div
                    key={field.key}
                    className={`p-3 rounded-lg border ${
                      issuePrompt
                        ? "border-rose-300 bg-rose-50/40"
                        : "border-transparent"
                    }`}
                  >
                    {field.type !== "checkbox" && (
                      <label className="block text-sm font-semibold text-slate-800 mb-1">
                        {field.label}
                        {field.required && (
                          <span className="text-rose-600 ml-1">*</span>
                        )}
                      </label>
                    )}

                    {field.type === "textarea" ? (
                      <textarea
                        rows={4}
                        disabled={!editable}
                        value={String(val ?? "")}
                        onChange={(e) =>
                          handleFieldChange(field.key, e.target.value)
                        }
                        placeholder={field.placeholder}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm disabled:bg-slate-100"
                      />
                    ) : field.type === "select" ? (
                      <select
                        disabled={!editable}
                        value={String(val ?? "")}
                        onChange={(e) =>
                          handleFieldChange(field.key, e.target.value)
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100"
                      >
                        <option value="">Select an option...</option>
                        {(field.options || []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : field.type === "checkbox" ? (
                      <label className="flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!editable}
                          checked={val === true}
                          onChange={(e) =>
                            handleFieldChange(field.key, e.target.checked)
                          }
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600"
                        />
                        <span>
                          {field.label}
                          {field.required && (
                            <span className="text-rose-600 ml-1">*</span>
                          )}
                        </span>
                      </label>
                    ) : (
                      <input
                        type={field.type}
                        disabled={!editable}
                        value={String(val ?? "")}
                        onChange={(e) =>
                          handleFieldChange(
                            field.key,
                            field.type === "number" && e.target.value !== ""
                              ? Number(e.target.value)
                              : e.target.value
                          )
                        }
                        placeholder={field.placeholder}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm disabled:bg-slate-100"
                      />
                    )}

                    {field.helperText && (
                      <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                        <Info className="w-3.5 h-3.5" />
                        {field.helperText}
                      </p>
                    )}

                    {issuePrompt && (
                      <p className="text-xs font-medium text-rose-700 mt-1.5">
                        {issuePrompt}
                      </p>
                    )}
                  </div>
                );
              })}

              {editable && (
                <div className="no-print pt-4 border-t border-slate-100 flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveDraft}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800"
                  >
                    <Save className="w-4 h-4" />
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleCheckMissingFields}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-semibold text-indigo-800"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Check Missing Fields
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="ml-auto inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                  >
                    <Send className="w-4 h-4" />
                    Submit for Approval
                  </button>
                </div>
              )}
            </form>

            {/* Clarification Comment Thread */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-indigo-600" />
                Clarification Messages
              </h3>
              <div className="space-y-2.5 max-h-64 overflow-y-auto">
                {submission.comments.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No messages yet. Use this thread if a reviewer requests
                    clarifications.
                  </p>
                ) : (
                  submission.comments.map((c, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                    >
                      <div className="flex justify-between text-slate-500 mb-1">
                        <strong className="text-slate-800">
                          {c.authorName} ({c.authorRole})
                        </strong>
                        <span>{new Date(c.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="text-slate-700">{c.message}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleAddComment} className="no-print flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a clarification note..."
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                >
                  Send
                </button>
              </form>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
