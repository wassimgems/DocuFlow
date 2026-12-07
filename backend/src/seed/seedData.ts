import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { connectDB } from "../db/connect";
import { AuditLog } from "../modules/audit/auditLog.model";
import { Notification } from "../modules/notifications/notification.model";
import { Submission } from "../modules/submissions/submission.model";
import { Template } from "../modules/templates/template.model";
import { User } from "../modules/users/user.model";
import { buildFallbackSummaryCards } from "../shared/services/aiClient";
import { validateResponsesDeterministic } from "../shared/services/validationService";

dotenv.config();

async function seed() {
  await connectDB();

  console.log("Clearing existing DocuFlow collections...");
  await Promise.all([
    User.deleteMany({}),
    Template.deleteMany({}),
    Submission.deleteMany({}),
    AuditLog.deleteMany({}),
    Notification.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash("DocuFlow123!", 10);

  const [layla, omar, karim, nadia] = await User.insertMany([
    {
      name: "Layla El Mansouri",
      email: "layla.admin@docuflow.demo",
      passwordHash,
      role: "admin",
      organization: "DocuFlow Operations",
      isActive: true,
    },
    {
      name: "Omar Bennani",
      email: "omar.reviewer@docuflow.demo",
      passwordHash,
      role: "reviewer",
      organization: "DocuFlow Operations",
      isActive: true,
    },
    {
      name: "Karim Tazi",
      email: "karim.signer@docuflow.demo",
      passwordHash,
      role: "signer",
      organization: "Atlas Digital Studio",
      isActive: true,
    },
    {
      name: "Nadia Idrissi",
      email: "nadia.signer@docuflow.demo",
      passwordHash,
      role: "signer",
      organization: "Casablanca Supply Co.",
      isActive: true,
    },
  ]);

  const contractorClauses = [
    {
      clauseKey: "clause_1",
      title: "Scope & Deliverables",
      originalText:
        "Contractor shall complete all agreed software deliverables and onboarding milestones according to the project schedule.",
      plainSummary:
        "Work & delivery expectation: Deliver the agreed milestones on time based on the project scope you submit.",
      category: "deliverables" as const,
      isKeyObligation: true,
    },
    {
      clauseKey: "clause_2",
      title: "Compensation & Invoicing",
      originalText:
        "Company will settle approved milestone invoices within 30 calendar days upon reviewer verification.",
      plainSummary:
        "Payment expectation: Approved milestone fees are paid within 30 days after review.",
      category: "payment" as const,
      isKeyObligation: true,
    },
    {
      clauseKey: "clause_3",
      title: "Confidentiality & Data Protection",
      originalText:
        "Contractor agrees to protect all proprietary documents and handle personal information responsibly in line with applicable privacy standards (Law 09-08).",
      plainSummary:
        "Privacy & confidentiality rule: Keep internal workspace files confidential and respect personal data privacy rules.",
      category: "confidentiality" as const,
      isKeyObligation: true,
    },
  ];

  const contractorFields = [
    {
      key: "full_name",
      label: "Full Legal Name",
      type: "text" as const,
      required: true,
      placeholder: "e.g., Karim Tazi",
      helperText: "Enter your full name as it should appear on the onboarding record.",
    },
    {
      key: "email",
      label: "Contact Email",
      type: "email" as const,
      required: true,
      placeholder: "karim@example.com",
      helperText: "Used for approval status notifications.",
    },
    {
      key: "engagement_type",
      label: "Engagement Type",
      type: "select" as const,
      required: true,
      options: ["Individual Contractor", "Agency / Company"],
      helperText: "Select whether you are onboarding individually or as a company.",
    },
    {
      key: "tax_id",
      label: "Company / Tax Registration ID",
      type: "text" as const,
      required: true,
      placeholder: "ICE-00192837",
      helperText: "Required when onboarding as an Agency / Company.",
      conditionalOn: { fieldKey: "engagement_type", equals: "Agency / Company" },
    },
    {
      key: "start_date",
      label: "Start Date",
      type: "date" as const,
      required: true,
      placeholder: "YYYY-MM-DD",
      helperText: "Expected commencement date (YYYY-MM-DD).",
    },
    {
      key: "compensation_amount",
      label: "Agreed Milestone Fee (MAD)",
      type: "number" as const,
      required: true,
      placeholder: "12000",
      helperText: "Enter numeric fee amount.",
    },
    {
      key: "project_scope",
      label: "Project Scope & Deliverables",
      type: "textarea" as const,
      required: true,
      placeholder: "Outline deliverables and timeline...",
      helperText: "Provide a clear summary of expected deliverables.",
    },
    {
      key: "terms_acknowledged",
      label: "I have reviewed the summary cards and agree to the onboarding terms",
      type: "checkbox" as const,
      required: true,
      helperText: "Required acknowledgement prior to submission.",
    },
  ];

  const contractorSummary = buildFallbackSummaryCards(
    "Contractor Onboarding Agreement",
    "Standard intake and service agreement for freelance contractors joining project teams.",
    contractorClauses,
    contractorFields
  );

  const vendorFields = [
    {
      key: "organization_name",
      label: "Vendor Organization Name",
      type: "text" as const,
      required: true,
      placeholder: "Atlas Supply SARL",
      helperText: "Registered legal entity name.",
    },
    {
      key: "contact_email",
      label: "Primary Contact Email",
      type: "email" as const,
      required: true,
      placeholder: "vendor@company.ma",
      helperText: "Primary contact for compliance & approvals.",
    },
    {
      key: "service_category",
      label: "Service Category",
      type: "select" as const,
      required: true,
      options: ["IT & Cloud", "Logistics", "Design & Media", "Consulting"],
      helperText: "Select the main category of services provided.",
    },
    {
      key: "nda_accepted",
      label: "I confirm acceptance of the Vendor Confidentiality & Non-Disclosure terms",
      type: "checkbox" as const,
      required: true,
      helperText: "Required confirmation.",
    },
  ];

  const vendorClauses = [
    {
      clauseKey: "clause_1",
      title: "Non-Disclosure Obligation",
      originalText:
        "Vendor shall not disclose non-public technical, operational, or customer data shared during procurement.",
      plainSummary:
        "Privacy & confidentiality rule: Do not share internal procurement or technical documents outside your authorized team.",
      category: "confidentiality" as const,
      isKeyObligation: true,
    },
  ];

  const vendorSummary = buildFallbackSummaryCards(
    "Vendor NDA & Intake Form",
    "Collects vendor profile information and confidentiality confirmation before procurement.",
    vendorClauses,
    vendorFields
  );

  const [contractorTpl, vendorTpl, draftTpl] = await Template.insertMany([
    {
      title: "Contractor Onboarding Agreement",
      category: "Onboarding",
      description:
        "Standard intake and service agreement for freelance contractors joining project teams.",
      purpose: "Capture contractor scope, start date, fee, and confidentiality acknowledgement.",
      status: "Active",
      draftText:
        "1. Scope & Deliverables: Contractor shall complete agreed deliverables.\n2. Compensation: Company pays milestone fees within 30 days.\n3. Confidentiality: Protect proprietary information.",
      clauses: contractorClauses,
      fields: contractorFields,
      summaryCards: contractorSummary.cards,
      summaryDisclaimer: contractorSummary.disclaimer,
      dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      createdBy: layla._id,
    },
    {
      title: "Vendor NDA & Intake Form",
      category: "Consent",
      description:
        "Collects vendor profile information and confidentiality confirmation before procurement.",
      purpose: "Onboard approved service vendors safely.",
      status: "Active",
      clauses: vendorClauses,
      fields: vendorFields,
      summaryCards: vendorSummary.cards,
      summaryDisclaimer: vendorSummary.disclaimer,
      dueDate: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
      createdBy: layla._id,
    },
    {
      title: "Annual Equipment Consent Draft",
      category: "Agreement",
      description: "Draft agreement for company hardware assignment (pending admin review).",
      status: "Draft",
      clauses: [
        {
          clauseKey: "clause_1",
          title: "Equipment Care",
          originalText: "Recipients must return assigned laptops in working condition upon offboarding.",
          plainSummary: "Key point: Take reasonable care of assigned hardware and return it when leaving.",
          category: "general",
          isKeyObligation: true,
        },
      ],
      fields: [
        {
          key: "full_name",
          label: "Recipient Full Name",
          type: "text",
          required: true,
        },
      ],
      summaryCards: [],
      createdBy: layla._id,
    },
  ]);

  // Submission 1: Karim Draft with missing fields
  const draftResponses = {
    full_name: "Karim Tazi",
    email: "karim.signer@docuflow.demo",
    engagement_type: "Individual Contractor",
  };
  const draftValidation = validateResponsesDeterministic(contractorFields, draftResponses);

  // Submission 2: Nadia Submitted (complete)
  const submittedResponses = {
    organization_name: "Casablanca Supply Co.",
    contact_email: "nadia.signer@docuflow.demo",
    service_category: "Logistics",
    nda_accepted: true,
  };
  const submittedValidation = validateResponsesDeterministic(vendorFields, submittedResponses);

  // Submission 3: Karim Approved
  const approvedResponses = {
    organization_name: "Atlas Digital Studio",
    contact_email: "karim.signer@docuflow.demo",
    service_category: "Design & Media",
    nda_accepted: true,
  };
  const approvedValidation = validateResponsesDeterministic(vendorFields, approvedResponses);

  // Submission 4: Nadia Action Required
  const actionReqResponses = {
    full_name: "Nadia Idrissi",
    email: "nadia.signer@docuflow.demo",
    engagement_type: "Agency / Company",
    tax_id: "",
    start_date: "2027-02-01",
    compensation_amount: 15000,
    project_scope: "Supply chain dashboard consulting.",
    terms_acknowledged: true,
  };
  const actionReqValidation = validateResponsesDeterministic(contractorFields, actionReqResponses);

  const now = new Date();
  const earlier = new Date(now.getTime() - 5 * 60 * 60 * 1000);

  const [sub1, sub2, sub3, sub4] = await Submission.insertMany([
    {
      templateId: contractorTpl._id,
      templateTitle: contractorTpl.title,
      signerId: karim._id,
      signerName: karim.name,
      signerEmail: karim.email,
      responses: draftResponses,
      status: "Draft",
      validationResult: draftValidation,
      hasMissingFields: !draftValidation.isComplete,
      dueDate: contractorTpl.dueDate,
    },
    {
      templateId: vendorTpl._id,
      templateTitle: vendorTpl.title,
      signerId: nadia._id,
      signerName: nadia.name,
      signerEmail: nadia.email,
      responses: submittedResponses,
      status: "Submitted",
      validationResult: submittedValidation,
      hasMissingFields: false,
      submittedAt: earlier,
      dueDate: vendorTpl.dueDate,
    },
    {
      templateId: vendorTpl._id,
      templateTitle: vendorTpl.title,
      signerId: karim._id,
      signerName: karim.name,
      signerEmail: karim.email,
      responses: approvedResponses,
      status: "Approved",
      validationResult: approvedValidation,
      hasMissingFields: false,
      assignedReviewerId: omar._id,
      signerVisibleNotes: "Vendor profile and NDA acknowledgement verified.",
      internalNotes: "Approved for Q1 design engagements.",
      submittedAt: new Date(now.getTime() - 24 * 60 * 60 * 1000),
      reviewedAt: new Date(now.getTime() - 20 * 60 * 60 * 1000),
      decidedAt: new Date(now.getTime() - 18 * 60 * 60 * 1000),
      dueDate: vendorTpl.dueDate,
    },
    {
      templateId: contractorTpl._id,
      templateTitle: contractorTpl.title,
      signerId: nadia._id,
      signerName: nadia.name,
      signerEmail: nadia.email,
      responses: actionReqResponses,
      status: "Action Required",
      validationResult: actionReqValidation,
      hasMissingFields: true,
      assignedReviewerId: omar._id,
      signerVisibleNotes: "Please enter your Company / Tax Registration ID (ICE) and re-submit.",
      submittedAt: earlier,
      reviewedAt: now,
      dueDate: contractorTpl.dueDate,
    },
  ]);

  await AuditLog.insertMany([
    {
      templateId: contractorTpl._id,
      action: "TEMPLATE_PUBLISHED",
      previousStatus: "Draft",
      newStatus: "Active",
      performedBy: layla._id,
      performedByName: layla.name,
      performedByRole: layla.role,
      notes: "Published Contractor Onboarding Agreement",
    },
    {
      submissionId: sub2._id,
      templateId: vendorTpl._id,
      action: "STATUS_TRANSITION",
      previousStatus: "Draft",
      newStatus: "Submitted",
      performedBy: nadia._id,
      performedByName: nadia.name,
      performedByRole: nadia.role,
      notes: "Submitted Vendor NDA & Intake Form",
    },
    {
      submissionId: sub3._id,
      templateId: vendorTpl._id,
      action: "STATUS_TRANSITION",
      previousStatus: "Under Review",
      newStatus: "Approved",
      performedBy: omar._id,
      performedByName: omar.name,
      performedByRole: omar.role,
      notes: "Vendor profile and NDA acknowledgement verified.",
    },
    {
      submissionId: sub4._id,
      templateId: contractorTpl._id,
      action: "STATUS_TRANSITION",
      previousStatus: "Submitted",
      newStatus: "Action Required",
      performedBy: omar._id,
      performedByName: omar.name,
      performedByRole: omar.role,
      notes: "Requested missing Company / Tax Registration ID.",
    },
  ]);

  await Notification.insertMany([
    {
      recipientId: omar._id,
      type: "NEW_SUBMISSION",
      title: `New Submission: ${vendorTpl.title}`,
      message: `${nadia.name} submitted "${vendorTpl.title}" for review.`,
      relatedSubmissionId: sub2._id,
      relatedTemplateId: vendorTpl._id,
    },
    {
      recipientId: karim._id,
      type: "APPROVED",
      title: `Approved: ${vendorTpl.title}`,
      message: "Vendor profile and NDA acknowledgement verified.",
      relatedSubmissionId: sub3._id,
      relatedTemplateId: vendorTpl._id,
    },
    {
      recipientId: nadia._id,
      type: "ACTION_REQUIRED",
      title: `Action Required: ${contractorTpl.title}`,
      message: "Please enter your Company / Tax Registration ID (ICE) and re-submit.",
      relatedSubmissionId: sub4._id,
      relatedTemplateId: contractorTpl._id,
    },
  ]);

  console.log("Seed completed successfully!");
  console.log("Demo accounts (password for all: DocuFlow123!):");
  console.log("  Admin:    layla.admin@docuflow.demo");
  console.log("  Reviewer: omar.reviewer@docuflow.demo");
  console.log("  Signer 1: karim.signer@docuflow.demo");
  console.log("  Signer 2: nadia.signer@docuflow.demo");
  console.log(`Seeded ${draftTpl.title} (Draft) + 2 Active templates + 4 submissions.`);

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
