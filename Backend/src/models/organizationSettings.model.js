import mongoose from "mongoose";

const DEFAULT_DEPARTMENTS = [
  {
    value: "engineering",
    label: "Engineering",
    jobTitles: [
      { value: "frontend-dev", label: "Frontend Developer" },
      { value: "backend-dev", label: "Backend Developer" },
      { value: "fullstack-dev", label: "Full-Stack Engineer" },
      { value: "qa-engineer", label: "QA Engineer" },
      { value: "devops-engineer", label: "DevOps Engineer" },
      { value: "tech-lead", label: "Tech Lead" },
    ],
  },
  {
    value: "product",
    label: "Product & Design",
    jobTitles: [
      { value: "product-manager", label: "Product Manager" },
      { value: "ui-ux-designer", label: "UI/UX Designer" },
      { value: "product-designer", label: "Product Designer" },
      { value: "business-analyst", label: "Business Analyst" },
    ],
  },
  {
    value: "marketing",
    label: "Marketing & Growth",
    jobTitles: [
      { value: "marketing-specialist", label: "Marketing Specialist" },
      { value: "content-strategist", label: "Content Strategist" },
      { value: "growth-lead", label: "Growth Lead" },
      { value: "seo-analyst", label: "SEO Analyst" },
    ],
  },
  {
    value: "customer",
    label: "Customer Success",
    jobTitles: [
      { value: "support-specialist", label: "Support Specialist" },
      { value: "account-manager", label: "Account Manager" },
      { value: "onboarding-lead", label: "Onboarding Lead" },
    ],
  },
  {
    value: "operations",
    label: "Operations & HR",
    jobTitles: [
      { value: "hr-manager", label: "HR Manager" },
      { value: "operations-coordinator", label: "Operations Coordinator" },
      { value: "talent-acquisition", label: "Talent Acquisition Specialist" },
    ],
  },
  {
    value: "leadership",
    label: "Executive & Leadership",
    jobTitles: [
      { value: "director-ops", label: "Director of Operations" },
      { value: "vp-engineering", label: "VP of Engineering" },
      { value: "cto", label: "Chief Technology Officer" },
      { value: "ceo", label: "Chief Executive Officer" },
    ],
  },
];

const organizationSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "default",
      unique: true,
    },
    orgName: {
      type: String,
      trim: true,
      default: "ZYRA Workspace",
    },
    domain: {
      type: String,
      trim: true,
      default: "zyra.cloudagentra.com",
    },
    timezone: {
      type: String,
      trim: true,
      default: "Asia/Kolkata (GMT+05:30)",
    },
    enforce2FA: {
      type: Boolean,
      default: true,
    },
    sessionTimeout: {
      type: String,
      trim: true,
      default: "12 Hours",
    },
    retentionDays: {
      type: String,
      trim: true,
      default: "90 Days",
    },
    storageQuotaBytes: {
      type: Number,
      default: 50 * 1024 * 1024 * 1024, // 50 GB
    },
    departments: {
      type: [mongoose.Schema.Types.Mixed],
      default: () => DEFAULT_DEPARTMENTS,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const DEFAULT_ORG_SETTINGS = {
  orgName: "ZYRA Workspace",
  domain: "zyra.cloudagentra.com",
  timezone: "Asia/Kolkata (GMT+05:30)",
  enforce2FA: true,
  sessionTimeout: "12 Hours",
  retentionDays: "90 Days",
  storageQuotaBytes: 50 * 1024 * 1024 * 1024,
  departments: DEFAULT_DEPARTMENTS,
};

const OrganizationSettingsModel = mongoose.model(
  "OrganizationSettings",
  organizationSettingsSchema
);

export default OrganizationSettingsModel;
