import { ITemplateField } from "../../modules/templates/template.model";
import { IFieldIssue, IValidationResult } from "../../modules/submissions/submission.model";

const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const isFieldActive = (
  field: ITemplateField,
  responses: Record<string, unknown>
): boolean => {
  if (!field.conditionalOn || !field.conditionalOn.fieldKey) {
    return true;
  }
  return responses[field.conditionalOn.fieldKey] === field.conditionalOn.equals;
};

const isEmptyValue = (value: unknown, type: string): boolean => {
  if (value === null || value === undefined) return true;
  if (type === "checkbox") return value !== true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
};

/**
 * Authoritative backend validator for required fields, formats, and conditional rules.
 */
export const validateResponsesDeterministic = (
  fields: ITemplateField[],
  responses: Record<string, unknown> = {}
): IValidationResult => {
  const missingFields: IFieldIssue[] = [];
  const formatErrors: IFieldIssue[] = [];
  const claritySuggestions: string[] = [];

  let activeRequiredCount = 0;
  let satisfiedRequiredCount = 0;

  for (const field of fields) {
    if (!isFieldActive(field, responses)) {
      continue;
    }

    const val = responses[field.key];
    const empty = isEmptyValue(val, field.type);

    if (field.required) {
      activeRequiredCount += 1;
      if (empty) {
        missingFields.push({
          key: field.key,
          label: field.label,
          reason:
            field.type === "checkbox"
              ? "Required confirmation is unchecked"
              : "Required field is missing",
          prompt:
            field.type === "checkbox"
              ? `Please check '${field.label}' to confirm.`
              : `Please complete '${field.label}'.${field.helperText ? ` (${field.helperText})` : ""}`,
        });
        continue;
      }
      satisfiedRequiredCount += 1;
    }

    if (empty) continue;

    if (field.type === "email") {
      if (typeof val !== "string" || !EMAIL_REGEX.test(val.trim())) {
        formatErrors.push({
          key: field.key,
          label: field.label,
          reason: "Invalid email format",
          prompt: `Enter a valid email address for '${field.label}' (e.g. name@company.com).`,
        });
      }
    } else if (field.type === "date") {
      if (typeof val !== "string" || !DATE_REGEX.test(val.trim())) {
        formatErrors.push({
          key: field.key,
          label: field.label,
          reason: "Invalid date format",
          prompt: `Use YYYY-MM-DD format for '${field.label}'.`,
        });
      }
    } else if (field.type === "number") {
      const parsed = Number(val);
      if (Number.isNaN(parsed) || parsed < 0) {
        formatErrors.push({
          key: field.key,
          label: field.label,
          reason: "Invalid number",
          prompt: `Enter a valid non-negative number for '${field.label}'.`,
        });
      }
    } else if (field.type === "select" && field.options && field.options.length > 0) {
      if (!field.options.includes(String(val))) {
        formatErrors.push({
          key: field.key,
          label: field.label,
          reason: "Invalid option selected",
          prompt: `Select one of: ${field.options.join(", ")}.`,
        });
      }
    } else if (field.type === "textarea" && typeof val === "string" && val.trim().length < 10) {
      claritySuggestions.push(
        `'${field.label}' is quite brief; consider adding a bit more detail for reviewers.`
      );
    }
  }

  const totalRequired = Math.max(activeRequiredCount, 1);
  const penalty = Math.min(formatErrors.length, satisfiedRequiredCount);
  const completenessScore =
    activeRequiredCount === 0 && formatErrors.length === 0
      ? 100
      : Math.max(0, Math.min(100, Math.round(((satisfiedRequiredCount - penalty) / totalRequired) * 100)));

  return {
    isComplete: missingFields.length === 0 && formatErrors.length === 0,
    completenessScore,
    missingFields,
    formatErrors,
    claritySuggestions,
    source: "backend",
    checkedAt: new Date(),
  };
};
