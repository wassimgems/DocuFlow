"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  FileCheck2,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";

const DEMO_ACCOUNTS = [
  {
    label: "Admin (Layla)",
    email: "layla.admin@docuflow.demo",
    role: "Workspace Admin",
  },
  {
    label: "Reviewer (Omar)",
    email: "omar.reviewer@docuflow.demo",
    role: "Reviewer / Approver",
  },
  {
    label: "Signer (Karim)",
    email: "karim.signer@docuflow.demo",
    role: "Signer / Respondent",
  },
  {
    label: "Signer (Nadia)",
    email: "nadia.signer@docuflow.demo",
    role: "Signer / Respondent",
  },
];

export default function HomePage() {
  const { user, loading, login, register } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [organization, setOrganization] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      if (user.role === "admin" || user.role === "reviewer") {
        router.replace("/workspace");
      } else {
        router.replace("/portal");
      }
    }
  }, [loading, user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const signedIn =
        mode === "login"
          ? await login(email, password)
          : await register(name, email, password, organization);
      if (signedIn.role === "admin" || signedIn.role === "reviewer") {
        router.push("/workspace");
      } else {
        router.push("/portal");
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Authentication failed. Verify the backend is running.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string) => {
    setMode("login");
    setEmail(demoEmail);
    setPassword("DocuFlow123!");
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/40 to-slate-100 flex items-center justify-center p-4 sm:p-8">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <section className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-100 text-indigo-800 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            Contract &amp; Form Intake Workspace
          </div>
          <div className="flex items-center gap-3">
            <span className="h-11 w-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <FileCheck2 className="w-6 h-6" />
            </span>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
              DocuFlow
            </h1>
          </div>
          <p className="text-slate-600 text-base leading-relaxed">
            Centralize agreement intake, AI-extracted clauses and fields,
            plain-language signer summary cards, missing-field validation, and
            auditable approval workflows in one workspace.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2 font-semibold text-slate-900 mb-1">
                <UserCheck className="w-4 h-4 text-indigo-600" />
                Signer &amp; Respondent Portal
              </div>
              <p className="text-xs text-slate-600">
                Read plain-language summary cards, fix missing fields before
                submitting, and track approval status.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2 font-semibold text-slate-900 mb-1">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Template &amp; Approval Workspace
              </div>
              <p className="text-xs text-slate-600">
                Upload drafts for AI clause/field extraction, review queues, and
                maintain complete audit histories.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white/80 border border-slate-200">
            <p className="text-xs font-semibold text-slate-700 mb-2">
              Quick-fill Demo Accounts (when seeded with{" "}
              <code className="bg-slate-100 px-1 py-0.5 rounded">npm run seed</code>
              ):
            </p>
            <div className="flex flex-wrap gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemo(acc.email)}
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 font-medium transition"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 bg-white rounded-2xl shadow-lg border border-slate-200 p-6 sm:p-8">
          <div className="flex gap-2 p-1 bg-slate-100 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`flex-1 py-2 text-sm font-semibold rounded-md transition ${
                mode === "login"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`flex-1 py-2 text-sm font-semibold rounded-md transition ${
                mode === "register"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              Register as Signer
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Karim Benali"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Organization (Optional)
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="Atlas Digital Studio"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting
                ? "Please wait..."
                : mode === "login"
                ? "Sign In to DocuFlow"
                : "Create Signer Account"}
            </button>
          </form>

          <p className="mt-4 text-[11px] text-slate-500 text-center">
            Educational prototype for structured document intake and approval
            tracking. Summaries aid clarity and are not formal legal advice.
          </p>
        </section>
      </div>
    </main>
  );
}
