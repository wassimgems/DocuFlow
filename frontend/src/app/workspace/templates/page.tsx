"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  CheckCircle2,
  FilePlus2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import {
  FieldType,
  Template,
  TemplateClause,
  TemplateField,
} from "@/lib/types";

export default function WorkspaceTemplatesPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [templates, setTemplates] = useState<Template[]>([]);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Onboarding");
  const [description, setDescription] = useState("");
  const [draftText, setDraftText] = useState("");
  const [draftFile, setDraftFile] = useState<File | null>(null);
  const [clauses, setClauses] = useState<TemplateClause[]>([]);
  const [fields, setFields] = useState<TemplateField[]>([]);
  const [extractWarnings, setExtractWarnings] = useState<string[]>([]);
  const [extractSource, setExtractSource] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && !user) router.replace("/");
    if (!loading && user && user.role === "signer") router.replace("/portal");
  }, [loading, user, router]);

  const loadTemplates = async () => {
    try {
      const res = await apiRequest<{ templates: Template[] }>("/api/templates");
      setTemplates(res.templates);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load templates");
    }
  };

  useEffect(() => {
    if (user && user.role !== "signer") loadTemplates();
  }, [user]);

  const handleExtract = async () => {
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      let res: {
        source: string;
        clauses: TemplateClause[];
        suggestedFields: TemplateField[];
        warnings: string[];
      };

      if (draftFile) {
        const formData = new FormData();
        formData.append("draftFile", draftFile);
        formData.append("title", title);
        formData.append("category", category);
        res = await apiRequest("/api/templates/extract", {
          method: "POST",
          body: formData,
        });
      } else {
        res = await apiRequest("/api/templates/extract", {
          method: "POST",
          body: JSON.stringify({ draftText, title, category }),
        });
      }

      setClauses(res.clauses);
      setFields(res.suggestedFields);
      setExtractWarnings(res.warnings || []);
      setExtractSource(res.source);
      setFeedback(
        `Extracted ${res.clauses.length} clauses and ${res.suggestedFields.length} candidate fields (${res.source}). Review and edit before saving.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction failed");
    } finally {
      setBusy(false);
    }
  };

  const addManualField = () => {
    const idx = fields.length + 1;
    setFields((prev) => [
      ...prev,
      {
        key: `field_${idx}`,
        label: `New Field ${idx}`,
        type: "text",
        required: true,
        placeholder: "",
        helperText: "",
        options: [],
      },
    ]);
  };

  const updateField = (index: number, patch: Partial<TemplateField>) => {
    setFields((prev) =>
      prev.map((f, i) => (i === index ? { ...f, ...patch } : f))
    );
  };

  const removeField = (index: number) => {
    setFields((prev) => prev.filter((_, i) => i !== index));
  };

  const removeClause = (index: number) => {
    setClauses((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveTemplate = async (publishImmediately: boolean) => {
    if (!title.trim() || !description.trim()) {
      setError("Title and description are required.");
      return;
    }
    if (publishImmediately && fields.length === 0) {
      setError("Add at least one field before publishing a template.");
      return;
    }

    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await apiRequest("/api/templates", {
        method: "POST",
        body: JSON.stringify({
          title,
          category,
          description,
          draftText,
          clauses,
          fields,
          status: publishImmediately ? "Active" : "Draft",
        }),
      });
      setTitle("");
      setDescription("");
      setDraftText("");
      setDraftFile(null);
      setClauses([]);
      setFields([]);
      setExtractWarnings([]);
      setFeedback(
        publishImmediately
          ? "Template published and signer summary cards generated!"
          : "Template saved as Draft."
      );
      await loadTemplates();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save template");
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async (id: string) => {
    try {
      await apiRequest(`/api/templates/${id}/publish`, { method: "PATCH" });
      await loadTemplates();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publish failed");
    }
  };

  const handleArchive = async (id: string) => {
    try {
      await apiRequest(`/api/templates/${id}/archive`, { method: "PATCH" });
      await loadTemplates();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Archive failed");
    }
  };

  if (loading || !user || user.role === "signer") return null;

  const isAdmin = user.role === "admin";

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Templates, Draft Upload &amp; AI Extraction
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Upload or paste an agreement draft to extract structured clauses and
            intake fields, review them, and publish to signers.
          </p>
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

        {/* AI Draft Extractor & Builder */}
        {isAdmin && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                Create Template from Draft or Scratch
              </h2>
              {extractSource && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                  Extraction source: {extractSource}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Template / Agreement Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Contractor Onboarding Agreement"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="Onboarding">Onboarding</option>
                  <option value="Agreement">Agreement</option>
                  <option value="Consent">Consent</option>
                  <option value="Intake Form">Intake Form</option>
                  <option value="Vendor">Vendor</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Description &amp; Purpose *
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain what this agreement or intake form covers..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-bold text-slate-800">
                  Draft Text or File Upload (.txt / .md) for AI Clause &amp; Field
                  Extraction
                </span>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer hover:bg-slate-50">
                  <Upload className="w-3.5 h-3.5" />
                  {draftFile ? draftFile.name : "Upload Draft File"}
                  <input
                    type="file"
                    accept=".txt,.md,.text"
                    className="hidden"
                    onChange={(e) => setDraftFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
              <textarea
                rows={5}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder="Paste agreement draft text here (e.g. '1. Scope: Contractor must deliver project scope by start date. 2. Payment: Provide [Tax ID] and email. 3. Confidentiality: Contractor agrees to keep information confidential.')"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleExtract}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {busy ? "Extracting..." : "Extract Clauses & Fields with AI"}
              </button>

              {extractWarnings.length > 0 && (
                <ul className="text-xs text-amber-700 list-disc list-inside">
                  {extractWarnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* Extracted Clauses Preview/Edit */}
            {clauses.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Extracted Clauses ({clauses.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {clauses.map((c, idx) => (
                    <div
                      key={c.clauseKey + idx}
                      className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-slate-900">{c.title}</strong>
                        <button
                          type="button"
                          onClick={() => removeClause(idx)}
                          className="text-rose-600 hover:text-rose-800"
                          title="Remove clause"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-slate-600">{c.plainSummary}</p>
                      <span className="inline-block text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-500">
                        {c.category}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Fields Editor */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Form Fields ({fields.length})
                </h3>
                <button
                  type="button"
                  onClick={addManualField}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Field
                </button>
              </div>

              {fields.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No fields added yet. Run AI extraction above or click &ldquo;Add
                  Field&rdquo;.
                </p>
              ) : (
                <div className="space-y-2">
                  {fields.map((field, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-lg border border-slate-200 bg-slate-50/60 items-center text-xs"
                    >
                      <input
                        type="text"
                        value={field.label}
                        onChange={(e) =>
                          updateField(idx, { label: e.target.value })
                        }
                        placeholder="Field Label"
                        className="sm:col-span-4 px-2.5 py-1.5 rounded border border-slate-300 bg-white"
                      />
                      <input
                        type="text"
                        value={field.key}
                        onChange={(e) =>
                          updateField(idx, { key: e.target.value })
                        }
                        placeholder="field_key"
                        className="sm:col-span-3 px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono"
                      />
                      <select
                        value={field.type}
                        onChange={(e) =>
                          updateField(idx, {
                            type: e.target.value as FieldType,
                          })
                        }
                        className="sm:col-span-2 px-2.5 py-1.5 rounded border border-slate-300 bg-white"
                      >
                        <option value="text">text</option>
                        <option value="textarea">textarea</option>
                        <option value="email">email</option>
                        <option value="number">number</option>
                        <option value="date">date</option>
                        <option value="checkbox">checkbox</option>
                        <option value="select">select</option>
                      </select>
                      <label className="sm:col-span-2 flex items-center gap-1.5 font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={field.required}
                          onChange={(e) =>
                            updateField(idx, { required: e.target.checked })
                          }
                        />
                        Required
                      </label>
                      <button
                        type="button"
                        onClick={() => removeField(idx)}
                        className="sm:col-span-1 text-rose-600 hover:text-rose-800 justify-self-end"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSaveTemplate(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800"
              >
                <FilePlus2 className="w-4 h-4" />
                Save as Draft
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSaveTemplate(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                <CheckCircle2 className="w-4 h-4" />
                Save &amp; Publish Active Template
              </button>
            </div>
          </section>
        )}

        {/* Existing Templates List */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">
            All Workspace Templates ({templates.length})
          </h2>
          <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200">
            {templates.map((tpl) => (
              <div
                key={tpl._id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900 text-sm">
                      {tpl.title}
                    </span>
                    <StatusBadge status={tpl.status} />
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      {tpl.category}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{tpl.description}</p>
                  <p className="text-[11px] text-slate-500">
                    {tpl.clauses.length} clauses • {tpl.fields.length} fields •{" "}
                    {tpl.summaryCards.length} summary cards
                  </p>
                </div>

                {isAdmin && (
                  <div className="flex gap-2 shrink-0">
                    {tpl.status !== "Active" && (
                      <button
                        type="button"
                        onClick={() => handlePublish(tpl._id)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        Publish
                      </button>
                    )}
                    {tpl.status !== "Archived" && (
                      <button
                        type="button"
                        onClick={() => handleArchive(tpl._id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        Archive
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
