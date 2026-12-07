"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  FileText,
  PlusCircle,
  Search,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { Submission, Template } from "@/lib/types";

export default function SignerPortalPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [search, setSearch] = useState("");
  const [busyTemplateId, setBusyTemplateId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      try {
        const [tplRes, subRes] = await Promise.all([
          apiRequest<{ templates: Template[] }>("/api/templates"),
          apiRequest<{ submissions: Submission[] }>("/api/submissions"),
        ]);
        setTemplates(tplRes.templates);
        setSubmissions(subRes.submissions);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load portal data");
      }
    };
    load();
  }, [user]);

  const startSubmission = async (templateId: string) => {
    setBusyTemplateId(templateId);
    setError("");
    try {
      const res = await apiRequest<{ submission: Submission }>("/api/submissions", {
        method: "POST",
        body: JSON.stringify({ templateId, responses: {} }),
      });
      router.push(`/portal/submissions/${res.submission._id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start form");
      setBusyTemplateId(null);
    }
  };

  if (loading || !user) return null;

  const filteredTemplates = templates.filter(
    (t) =>
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      t.category.toLowerCase().includes(search.toLowerCase())
  );

  const actionRequiredCount = submissions.filter(
    (s) => s.status === "Action Required"
  ).length;
  const draftCount = submissions.filter((s) => s.status === "Draft").length;
  const approvedCount = submissions.filter((s) => s.status === "Approved").length;

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Signer &amp; Respondent Portal
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Review plain-language summary cards, complete required fields, and
              track approval decisions.
            </p>
          </div>
          <div className="flex gap-3 text-xs">
            <div className="px-3.5 py-2 rounded-xl bg-white border border-slate-200">
              <span className="text-slate-500 block">Drafts</span>
              <span className="text-lg font-bold text-slate-900">{draftCount}</span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-orange-50 border border-orange-200">
              <span className="text-orange-700 block">Action Required</span>
              <span className="text-lg font-bold text-orange-900">
                {actionRequiredCount}
              </span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200">
              <span className="text-emerald-700 block">Approved</span>
              <span className="text-lg font-bold text-emerald-900">
                {approvedCount}
              </span>
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        {/* Active Templates */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900">
              Available Agreements &amp; Intake Forms
            </h2>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search forms or categories..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {filteredTemplates.length === 0 ? (
            <div className="p-8 bg-white rounded-xl border border-slate-200 text-center text-sm text-slate-500">
              No active agreements or forms available right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTemplates.map((tpl) => (
                <div
                  key={tpl._id}
                  className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                        {tpl.category}
                      </span>
                      <span className="text-xs text-slate-500">
                        {tpl.fields.length} fields
                      </span>
                    </div>
                    <h3 className="font-semibold text-slate-900 text-base">
                      {tpl.title}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1.5 line-clamp-3">
                      {tpl.description}
                    </p>
                    {tpl.dueDate && (
                      <p className="mt-3 text-[11px] text-amber-700 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        Due: {new Date(tpl.dueDate).toLocaleDateString()}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={busyTemplateId === tpl._id}
                    onClick={() => startSubmission(tpl._id)}
                    className="mt-5 w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition disabled:opacity-60"
                  >
                    <PlusCircle className="w-4 h-4" />
                    {busyTemplateId === tpl._id
                      ? "Opening Form..."
                      : "Open & Complete Form"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* My Submissions */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">
            My Submissions &amp; Approval Tracking
          </h2>

          {submissions.length === 0 ? (
            <div className="p-8 bg-white rounded-xl border border-slate-200 text-center text-sm text-slate-500">
              You have not started any submissions yet. Pick an active form
              above to begin.
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200 overflow-hidden">
              {submissions.map((sub) => (
                <div
                  key={sub._id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <FileText className="w-4 h-4 text-indigo-600" />
                      <span className="font-semibold text-slate-900 text-sm">
                        {sub.templateTitle}
                      </span>
                      <StatusBadge status={sub.status} />
                      {sub.hasMissingFields && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                          <AlertTriangle className="w-3 h-3" />
                          Missing fields
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      Completeness:{" "}
                      <strong className="text-slate-700">
                        {sub.validationResult?.completenessScore ?? 0}%
                      </strong>{" "}
                      • Last updated{" "}
                      {new Date(sub.updatedAt).toLocaleString()}
                    </p>
                    {sub.signerVisibleNotes && (
                      <p className="text-xs text-slate-700 bg-slate-100 px-2.5 py-1.5 rounded-md">
                        <strong>Reviewer note:</strong> {sub.signerVisibleNotes}
                      </p>
                    )}
                  </div>

                  <Link
                    href={`/portal/submissions/${sub._id}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 shrink-0"
                  >
                    {sub.status === "Draft" || sub.status === "Action Required"
                      ? "Continue / Fix"
                      : "View Details"}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
