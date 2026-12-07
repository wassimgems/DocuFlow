"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Inbox,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { DashboardMetrics, SubmissionStatus } from "@/lib/types";

const STATUS_ORDER: SubmissionStatus[] = [
  "Draft",
  "Submitted",
  "Under Review",
  "Action Required",
  "Approved",
  "Rejected",
];

export default function WorkspaceDashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && !user) router.replace("/");
    if (!loading && user && user.role === "signer") router.replace("/portal");
  }, [loading, user, router]);

  useEffect(() => {
    if (!user || user.role === "signer") return;
    apiRequest<DashboardMetrics>("/api/dashboard/metrics")
      .then(setMetrics)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Failed to load metrics")
      );
  }, [user]);

  if (loading || !user || user.role === "signer") return null;

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Template &amp; Approval Workspace
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Operational metrics across agreement templates, submission queues,
              completeness checks, and turnaround.
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/workspace/templates"
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800"
            >
              Manage Templates &amp; AI Drafts
            </Link>
            <Link
              href="/workspace/submissions"
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              Open Approval Queue
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        {metrics && (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white p-5 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Active Templates</span>
                  <FileText className="w-4 h-4 text-indigo-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {metrics.activeTemplates}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  of {metrics.totalTemplates} total templates
                </p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Total Submissions</span>
                  <Inbox className="w-4 h-4 text-blue-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {metrics.totalSubmissions}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  across all statuses
                </p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Pending Reviews</span>
                  <Clock className="w-4 h-4 text-amber-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {metrics.pendingReviews}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Submitted + Under Review
                </p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Missing-Field Warnings</span>
                  <AlertTriangle className="w-4 h-4 text-orange-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {metrics.missingWarningsCount}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Incomplete / Action Required
                </p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Approval Rate</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {metrics.approvalRate}%
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Avg turnaround: {metrics.avgReviewTimeHours}h
                </p>
              </div>
            </section>

            {/* Status Breakdown */}
            <section className="bg-white rounded-xl border border-slate-200 p-6">
              <h2 className="text-base font-bold text-slate-900 mb-4">
                Submissions by Approval Stage
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {STATUS_ORDER.map((status) => (
                  <Link
                    key={status}
                    href={`/workspace/submissions?status=${encodeURIComponent(
                      status
                    )}`}
                    className="p-4 rounded-xl bg-slate-50 hover:bg-indigo-50/60 border border-slate-200 transition"
                  >
                    <p className="text-xs font-medium text-slate-600">
                      {status}
                    </p>
                    <p className="text-2xl font-bold text-slate-900 mt-1">
                      {metrics.statusBreakdown[status] ?? 0}
                    </p>
                  </Link>
                ))}
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Common Missing Fields */}
              <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">
                  Most Common Missing Fields
                </h2>
                {metrics.commonMissingFields.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No missing-field warnings recorded right now.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {metrics.commonMissingFields.map((item) => (
                      <div
                        key={item.label}
                        className="flex items-center justify-between text-xs p-3 rounded-lg bg-slate-50 border border-slate-200"
                      >
                        <span className="font-medium text-slate-800">
                          {item.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                          {item.count}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Recent Audit Activity */}
              <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-indigo-600" />
                  Recent Workspace &amp; Approval Activity
                </h2>
                {metrics.recentActivity.length === 0 ? (
                  <p className="text-xs text-slate-500">No activity yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                    {metrics.recentActivity.map((log) => (
                      <div key={log._id} className="py-3 text-xs space-y-0.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-800">
                            {log.newStatus
                              ? `${log.previousStatus || "Start"} → ${
                                  log.newStatus
                                }`
                              : log.action}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                        {log.notes && (
                          <p className="text-slate-600">{log.notes}</p>
                        )}
                        <p className="text-[11px] text-slate-500">
                          By {log.performedByName} ({log.performedByRole})
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
