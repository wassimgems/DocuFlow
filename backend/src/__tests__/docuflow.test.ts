import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import app from "../app";
import { AuditLog } from "../modules/audit/auditLog.model";
import { Notification } from "../modules/notifications/notification.model";
import { Submission } from "../modules/submissions/submission.model";
import { Template } from "../modules/templates/template.model";
import { User } from "../modules/users/user.model";

let mongoServer: MongoMemoryServer;

async function registerAndPromote(
  name: string,
  email: string,
  role: "admin" | "reviewer" | "signer"
) {
  const res = await request(app).post("/api/auth/register").send({
    name,
    email,
    password: "Password123!",
    organization: "Test Org",
  });
  expect(res.status).toBe(201);
  if (role !== "signer") {
    await User.findByIdAndUpdate(res.body.user.id, { role });
    const loginRes = await request(app).post("/api/auth/login").send({
      email,
      password: "Password123!",
    });
    return { token: loginRes.body.token as string, user: loginRes.body.user };
  }
  return { token: res.body.token as string, user: res.body.user };
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Template.deleteMany({}),
    Submission.deleteMany({}),
    AuditLog.deleteMany({}),
    Notification.deleteMany({}),
  ]);
});

describe("DocuFlow End-to-End API, RBAC, Validation & Workflow", () => {
  it("enforces role-based and ownership-based access control", async () => {
    const admin = await registerAndPromote("Layla Admin", "layla@docuflow.test", "admin");
    const reviewer = await registerAndPromote("Omar Reviewer", "omar@docuflow.test", "reviewer");
    const signer1 = await registerAndPromote("Karim Signer", "karim@docuflow.test", "signer");
    const signer2 = await registerAndPromote("Nadia Signer", "nadia@docuflow.test", "signer");

    // Signer cannot create templates
    const forbiddenCreate = await request(app)
      .post("/api/templates")
      .set("Authorization", `Bearer ${signer1.token}`)
      .send({ title: "Unauthorized", description: "Should fail" });
    expect(forbiddenCreate.status).toBe(403);

    // Reviewer cannot list/manage admin users
    const forbiddenUsers = await request(app)
      .get("/api/auth/users")
      .set("Authorization", `Bearer ${reviewer.token}`);
    expect(forbiddenUsers.status).toBe(403);

    // Admin creates a Draft template
    const draftTplRes = await request(app)
      .post("/api/templates")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        title: "Contractor Onboarding Agreement",
        category: "Onboarding",
        description: "Standard onboarding terms for freelance contractors.",
        fields: [
          { key: "full_name", label: "Full Name", type: "text", required: true },
          { key: "start_date", label: "Start Date", type: "date", required: true },
        ],
        status: "Draft",
      });
    expect(draftTplRes.status).toBe(201);
    const tplId = draftTplRes.body.template._id;

    // Signer cannot read Draft template
    const signerDraftRead = await request(app)
      .get(`/api/templates/${tplId}`)
      .set("Authorization", `Bearer ${signer1.token}`);
    expect(signerDraftRead.status).toBe(403);

    // Admin publishes template
    const publishRes = await request(app)
      .patch(`/api/templates/${tplId}/publish`)
      .set("Authorization", `Bearer ${admin.token}`);
    expect(publishRes.status).toBe(200);
    expect(publishRes.body.template.status).toBe("Active");

    // Signer 1 creates a draft submission
    const subRes = await request(app)
      .post("/api/submissions")
      .set("Authorization", `Bearer ${signer1.token}`)
      .send({
        templateId: tplId,
        responses: { full_name: "Karim Benali" },
      });
    expect(subRes.status).toBe(201);
    const subId = subRes.body.submission._id;

    // Signer 2 cannot read Signer 1's submission
    const otherRead = await request(app)
      .get(`/api/submissions/${subId}`)
      .set("Authorization", `Bearer ${signer2.token}`);
    expect(otherRead.status).toBe(403);
  });

  it("blocks incomplete submissions, preserves draft data, and tracks approval transitions with audit logs", async () => {
    const admin = await registerAndPromote("Layla Admin", "layla@docuflow.test", "admin");
    const reviewer = await registerAndPromote("Omar Reviewer", "omar@docuflow.test", "reviewer");
    const signer = await registerAndPromote("Karim Signer", "karim@docuflow.test", "signer");

    // AI extraction endpoint (graceful fallback in test mode)
    const extractRes = await request(app)
      .post("/api/templates/extract")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        title: "Vendor Agreement",
        draftText:
          "1. Scope: Contractor must deliver the agreed project scope.\n2. Payment: Provide email and start date and agree to terms.",
      });
    expect(extractRes.status).toBe(200);
    expect(extractRes.body.clauses.length).toBeGreaterThan(0);

    // Publish active template with conditional & required fields
    const tplRes = await request(app)
      .post("/api/templates")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        title: "Freelance Service Intake",
        category: "Agreement",
        description: "Collects contractor onboarding details and acknowledgements.",
        status: "Active",
        clauses: extractRes.body.clauses,
        fields: [
          { key: "full_name", label: "Full Name", type: "text", required: true },
          { key: "start_date", label: "Start Date", type: "date", required: true },
          { key: "project_scope", label: "Project Scope", type: "textarea", required: true },
          { key: "terms_acknowledged", label: "Acknowledge Terms", type: "checkbox", required: true },
        ],
      });
    expect(tplRes.status).toBe(201);
    const tplId = tplRes.body.template._id;

    // Signer creates draft with missing start_date and project_scope
    const createSub = await request(app)
      .post("/api/submissions")
      .set("Authorization", `Bearer ${signer.token}`)
      .send({
        templateId: tplId,
        responses: { full_name: "Karim Benali" },
      });
    expect(createSub.status).toBe(201);
    const subId = createSub.body.submission._id;
    expect(createSub.body.submission.hasMissingFields).toBe(true);

    // Attempting to submit incomplete form fails with 400 and preserves Draft
    const blockedSubmit = await request(app)
      .post(`/api/submissions/${subId}/submit`)
      .set("Authorization", `Bearer ${signer.token}`)
      .send({
        responses: { full_name: "Karim Benali" },
      });
    expect(blockedSubmit.status).toBe(400);
    expect(blockedSubmit.body.submission.status).toBe("Draft");
    expect(blockedSubmit.body.validationResult.missingFields.length).toBe(3);

    // Signer cannot force status directly via reviewer endpoint
    const signerForce = await request(app)
      .patch(`/api/submissions/${subId}/status`)
      .set("Authorization", `Bearer ${signer.token}`)
      .send({ status: "Approved" });
    expect(signerForce.status).toBe(403);

    // Signer completes all fields and submits successfully
    const validSubmit = await request(app)
      .post(`/api/submissions/${subId}/submit`)
      .set("Authorization", `Bearer ${signer.token}`)
      .send({
        responses: {
          full_name: "Karim Benali",
          start_date: "2027-01-15",
          project_scope: "Build and test DocuFlow intake UI modules.",
          terms_acknowledged: true,
        },
      });
    expect(validSubmit.status).toBe(200);
    expect(validSubmit.body.submission.status).toBe("Submitted");
    expect(validSubmit.body.submission.hasMissingFields).toBe(false);

    // Reviewer moves to Under Review with internal note
    const underReviewRes = await request(app)
      .patch(`/api/submissions/${subId}/status`)
      .set("Authorization", `Bearer ${reviewer.token}`)
      .send({
        status: "Under Review",
        notes: "Reviewing deliverables and start date.",
        internalNotes: "Internal check: verify tax ID later.",
      });
    expect(underReviewRes.status).toBe(200);
    expect(underReviewRes.body.submission.status).toBe("Under Review");

    // Signer cannot see internalNotes
    const signerView = await request(app)
      .get(`/api/submissions/${subId}`)
      .set("Authorization", `Bearer ${signer.token}`);
    expect(signerView.status).toBe(200);
    expect(signerView.body.submission.internalNotes).toBeUndefined();

    // Reviewer approves submission
    const approveRes = await request(app)
      .patch(`/api/submissions/${subId}/status`)
      .set("Authorization", `Bearer ${reviewer.token}`)
      .send({
        status: "Approved",
        notes: "All required fields verified and approved.",
      });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.submission.status).toBe("Approved");

    // Invalid transition from Approved back to Action Required is blocked
    const invalidTransition = await request(app)
      .patch(`/api/submissions/${subId}/status`)
      .set("Authorization", `Bearer ${reviewer.token}`)
      .send({
        status: "Action Required",
        notes: "Too late",
      });
    expect(invalidTransition.status).toBe(400);

    // Audit trail contains transitions
    const auditRes = await request(app)
      .get(`/api/submissions/${subId}/audit`)
      .set("Authorization", `Bearer ${signer.token}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.logs.length).toBeGreaterThanOrEqual(4);

    // Signer received approval notification
    const notifRes = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${signer.token}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.notifications.some((n: { type: string }) => n.type === "APPROVED")).toBe(true);

    // Dashboard metrics reflect real DB records
    const metricsRes = await request(app)
      .get("/api/dashboard/metrics")
      .set("Authorization", `Bearer ${admin.token}`);
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.body.statusBreakdown.Approved).toBe(1);
    expect(metricsRes.body.approvalRate).toBe(100);
  });
});
