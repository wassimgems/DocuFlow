"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowRight, Filter, Search } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { Submission } from "@/lib/types";

function SubmissionsQueueContent() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [statusFilter, setStatusFilter] = useState(
    searchParams.get("status") || ""
  );
  const [missingFilter, setMissingFilter] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && !user) router.replace("/");
    if (!loading && user && user.role === "signer") router.replace("/portal");
  }, [loading, user, router]);

  const loadQueue = async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (missingFilter) params.set("hasMissingFields", missingFilter);
      if (search.trim()) params.set("search", search.trim());

      const res = await apiRequest<{ submissions: Submission[] }>(
        `/api/submissions?${params.toString()}`
      );
      setSubmissions(res.submissions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load queue");
    }
  };

  useEffect(() => {
    if (user && user.role !== "signer") loadQueue();
  }, [user, statusFilter, missingFilter]);

  if (loading || !user || user.role === "signer") return null;

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Submission &amp; Approval Queue
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Filter incoming agreements by approval stage, missing-field warnings,
            or signer name.
          </p>
        </div>

        {/* Filter Bar */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadQueue()}
              placeholder="Search signer name, email, or form title..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
          >
            <option value="">All Statuses</option>
            <option value="Draft">Draft</option>
            <option value="Submitted">Submitted</option>
            <option value="Under Review">Under Review</option>
            <option value="Action Required">Action Required</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select>

          <div className="flex gap-2">
            <select
              value={missingFilter}
              onChange={(e) => setMissingFilter(e.target.value)}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="">All Validation States</option>
              <option value="true">Has Missing Fields</option>
              <option value="false">Complete Only</option>
            </select>
            <button
              type="button"
              onClick={loadQueue}
              className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <Filter className="w-3.5 h-3.5" />
              Apply
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200 overflow-hidden">
          {submissions.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No submissions match the selected filters.
            </p>
          ) : (
            submissions.map((sub) => (
              <div
                key={sub._id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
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
                  <p className="text-xs text-slate-600">
                    Signer: <strong>{sub.signerName}</strong> ({sub.signerEmail}) •
                    Completeness: {sub.validationResult?.completenessScore ?? 0}%
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Updated {new Date(sub.updatedAt).toLocaleString()}
                  </p>
                </div>

                <Link
                  href={`/workspace/submissions/${sub._id}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0"
                >
                  Inspect &amp; Review
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}

export default function WorkspaceSubmissionsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading queue...</div>}>
      <SubmissionsQueueContent />
    </Suspense>
  );
}
