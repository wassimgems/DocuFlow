import { User, UserRole } from "@/features/auth/types";
import {
  Submission,
  Template,
  TemplateClause,
  TemplateField,
} from "@/features/submissions/types";
import { apiRequest } from "@/shared/lib/api";
import { DashboardMetrics } from "./types";

export const workspaceApi = {
  getMetrics: () => apiRequest<DashboardMetrics>("/api/dashboard/metrics"),
  listUsers: () => apiRequest<{ users: User[] }>("/api/users"),
  createUser: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    organization: string;
  }) =>
    apiRequest<{ user: User }>("/api/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateUser: (id: string, updates: Partial<Pick<User, "isActive" | "role" | "name" | "organization">>) =>
    apiRequest<{ user: User }>(`/api/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    }),
  listSubmissions: (params: URLSearchParams) =>
    apiRequest<{ submissions: Submission[] }>(
      `/api/submissions?${params.toString()}`
    ),
  transitionStatus: (
    id: string,
    payload: { status: string; notes: string; internalNotes?: string }
  ) =>
    apiRequest<{ submission: Submission }>(`/api/submissions/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  listTemplates: () => apiRequest<{ templates: Template[] }>("/api/templates"),
  extractDraft: (formData: FormData) =>
    apiRequest<{
      clauses: TemplateClause[];
      fields: TemplateField[];
      suggestedTitle?: string;
      suggestedDescription?: string;
      source?: string;
    }>("/api/templates/extract", {
      method: "POST",
      body: formData,
    }),
  createTemplate: (payload: Record<string, unknown>) =>
    apiRequest<{ template: Template }>("/api/templates", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  publishTemplate: (id: string) =>
    apiRequest<{ template: Template }>(`/api/templates/${id}/publish`, {
      method: "PATCH",
    }),
  archiveTemplate: (id: string) =>
    apiRequest<{ template: Template }>(`/api/templates/${id}/archive`, {
      method: "PATCH",
    }),
  summarizeTemplate: (id: string) =>
    apiRequest<{ template: Template; summarySource: string }>(
      `/api/templates/${id}/summarize`,
      { method: "POST" }
    ),
};
