"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  MessageSquare,
  Printer,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { AuditLog, Submission, Template } from "@/lib/types";

export default function WorkspaceSubmissionReviewPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useAuth();
  const router = useRouter();

  const [submission, setSubmission] = useState<Submission | null>(null);
  const [template, setTemplate] = useState<Template | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notes, setNotes] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [commentMsg, setCommentMsg] = useState("");
  const [commentVisibility, setCommentVisibility] = useState<"public" | "internal">(
    "public"
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (!loading && !user) router.replace("/");
    if (!loading && user && user.role === "signer") router.replace("/portal");
  }, [loading, user, router]);

  const loadAll = async () => {
    try {
      const [subRes, auditRes] = await Promise.all([
        apiRequest<{ submission: Submission; template: Template }>(
          `/api/submissions/${id}`
        ),
        apiRequest<{ logs: AuditLog[] }>(`/api/submissions/${id}/audit`),
      ]);
      setSubmission(subRes.submission);
      setTemplate(subRes.template);
      setInternalNotes(subRes.submission.internalNotes || "");
      setAuditLogs(auditRes.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load submission");
    }
  };

  useEffect(() => {
    if (user && user.role !== "signer" && id) loadAll();
  }, [user, id]);

  const transitionStatus = async (
    targetStatus: "Under Review" | "Action Required" | "Approved" | "Rejected"
  ) => {
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const res = await apiRequest<{ submission: Submission }>(
        `/api/submissions/${id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: targetStatus,
            notes,
            internalNotes,
          }),
        }
      );
      setSubmission(res.submission);
      setNotes("");
      setFeedback(`Submission status updated to "${targetStatus}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status update failed");
    } finally {
      setBusy(false);
    }
  };

  const addComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentMsg.trim()) return;
    try {
      const res = await apiRequest<{ submission: Submission }>(
        `/api/submissions/${id}/comments`,
        {
          method: "POST",
          body: JSON.stringify({
            message: commentMsg,
            visibility: commentVisibility,
          }),
        }
      );
      setSubmission(res.submission);
      setCommentMsg("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add comment");
    }
  };

  if (loading || !user || user.role === "signer" || !submission || !template) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <div className="max-w-6xl mx-auto p-8 text-sm text-slate-500">
          {error || "Loading submission inspection view..."}
        </div>
      </div>
    );
  }

  const canReview =
    submission.status === "Submitted" ||
    submission.status === "Under Review" ||
    submission.status === "Action Required";

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="no-print flex items-center justify-between">
          <Link
            href="/workspace/submissions"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Approval Queue
          </Link>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
          >
            <Printer className="w-4 h-4" />
            Print Summary
          </button>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900">
                {template.title}
              </h1>
              <StatusBadge status={submission.status} />
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Signer: <strong>{submission.signerName}</strong> ({submission.signerEmail}) •
              Completeness: {submission.validationResult?.completenessScore ?? 0}%
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}
        {feedback && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            {feedback}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Signer Responses & Validation */}
          <section className="lg:col-span-7 space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900">
                Submitted Responses
              </h2>
              <div className="divide-y divide-slate-100">
                {template.fields.map((f) => {
                  const val = submission.responses?.[f.key];
                  return (
                    <div key={f.key} className="py-3 text-xs">
                      <p className="font-semibold text-slate-700">
                        {f.label}{" "}
                        {f.required && <span className="text-rose-500">*</span>}
                      </p>
                      <p className="text-slate-900 mt-1 whitespace-pre-wrap">
                        {val === undefined || val === null || val === ""
                          ? "— (not provided)"
                          : typeof val === "boolean"
                          ? val
                            ? "Yes / Confirmed"
                            : "No"
                          : String(val)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Validation Findings */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Validation &amp; Completeness Check
              </h3>
              {submission.validationResult?.isComplete ? (
                <p className="text-xs text-emerald-700 font-medium">
                  All required fields and formats passed backend validation.
                </p>
              ) : (
                <ul className="text-xs text-rose-700 list-disc list-inside space-y-1">
                  {submission.validationResult?.missingFields.map((m) => (
                    <li key={m.key}>
                      <strong>{m.label}:</strong> {m.reason}
                    </li>
                  ))}
                  {submission.validationResult?.formatErrors.map((e) => (
                    <li key={e.key}>
                      <strong>{e.label}:</strong> {e.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Right: Approval Actions, Comments & Audit */}
          <aside className="lg:col-span-5 space-y-6">
            <div className="no-print bg-white rounded-xl border border-slate-200 p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
                Approval Stage Controls
              </h2>

              {!canReview ? (
                <p className="text-xs text-slate-500">
                  This submission is in terminal/draft state ({submission.status})
                  and cannot be transitioned right now.
                </p>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Reviewer Note (visible to signer)
                    </label>
                    <textarea
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Required for Action Required or Rejected decisions..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Internal Reviewer Note (hidden from signer)
                    </label>
                    <textarea
                      rows={2}
                      value={internalNotes}
                      onChange={(e) => setInternalNotes(e.target.value)}
                      placeholder="Internal compliance/team observations..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2">
                    {(submission.status === "Submitted" ||
                      submission.status === "Action Required") && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => transitionStatus("Under Review")}
                        className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold"
                      >
                        Mark Under Review
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => transitionStatus("Action Required")}
                      className="px-3 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
                    >
                      Request Changes
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => transitionStatus("Approved")}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => transitionStatus("Rejected")}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Comments */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-indigo-600" />
                Review Comments
              </h3>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {submission.comments.map((c, i) => (
                  <div
                    key={i}
                    className={`p-2.5 rounded-lg border text-xs ${
                      c.visibility === "internal"
                        ? "bg-amber-50 border-amber-200"
                        : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                      <strong>
                        {c.authorName} ({c.visibility})
                      </strong>
                      <span>{new Date(c.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-slate-800">{c.message}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={addComment} className="no-print space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={commentMsg}
                    onChange={(e) => setCommentMsg(e.target.value)}
                    placeholder="Add review comment..."
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                  <select
                    value={commentVisibility}
                    onChange={(e) =>
                      setCommentVisibility(
                        e.target.value as "public" | "internal"
                      )
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    <option value="public">Public</option>
                    <option value="internal">Internal</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                >
                  Post Comment
                </button>
              </form>
            </div>

            {/* Audit Log */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600" />
                Audit History
              </h3>
              <div className="space-y-2.5">
                {auditLogs.map((log) => (
                  <div
                    key={log._id}
                    className="text-xs border-l-2 border-indigo-200 pl-3"
                  >
                    <p className="font-semibold text-slate-800">
                      {log.newStatus
                        ? `${log.previousStatus || "Start"} → ${log.newStatus}`
                        : log.action}
                    </p>
                    {log.notes && <p className="text-slate-600">{log.notes}</p>}
                    <p className="text-[11px] text-slate-400">
                      {log.performedByName} •{" "}
                      {new Date(log.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
