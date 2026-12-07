import { apiRequest } from "@/shared/lib/api";
import { AuditLog, Submission, Template, ValidationResult } from "./types";

export const submissionsApi = {
  listActiveTemplates: () =>
    apiRequest<{ templates: Template[] }>("/api/templates"),
  listMine: () =>
    apiRequest<{ submissions: Submission[] }>("/api/submissions"),
  getById: (id: string) =>
    apiRequest<{ submission: Submission; template: Template }>(
      `/api/submissions/${id}`
    ),
  getAudit: (id: string) =>
    apiRequest<{ logs: AuditLog[] }>(`/api/submissions/${id}/audit`),
  createDraft: (templateId: string, responses: Record<string, unknown> = {}) =>
    apiRequest<{ submission: Submission }>("/api/submissions", {
      method: "POST",
      body: JSON.stringify({ templateId, responses }),
    }),
  saveDraft: (id: string, responses: Record<string, unknown>) =>
    apiRequest<{ submission: Submission }>(`/api/submissions/${id}`, {
      method: "PUT",
      body: JSON.stringify({ responses }),
    }),
  validate: (id: string, responses: Record<string, unknown>) =>
    apiRequest<{ validationResult: ValidationResult; submission: Submission }>(
      `/api/submissions/${id}/validate`,
      {
        method: "POST",
        body: JSON.stringify({ responses }),
      }
    ),
  submit: (id: string, responses: Record<string, unknown>) =>
    apiRequest<{ submission: Submission }>(`/api/submissions/${id}/submit`, {
      method: "POST",
      body: JSON.stringify({ responses }),
    }),
  addComment: (id: string, message: string, visibility: "public" | "internal" = "public") =>
    apiRequest<{ submission: Submission }>(`/api/submissions/${id}/comments`, {
      method: "POST",
      body: JSON.stringify({ message, visibility }),
    }),
};
