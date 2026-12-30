/**
 * Core MongoDB collection names aligned with Advancerex V2 Design (Section 04).
 * Every broker-owned document must carry `brokerId`, `schemaVersion`,
 * timestamps (UTC), and an actor reference.
 */
export const COLLECTIONS = {
  // Platform
  brokers: "brokers",
  plans: "plans",
  servicePrices: "servicePrices",
  subscriptions: "subscriptions",

  // Identity & Organisation
  users: "users",
  memberships: "memberships",
  roles: "roles",
  orgNodes: "orgNodes",
  treeVersions: "treeVersions",
  orgTransfers: "orgTransfers",
  invites: "invites",
  masters: "masters",
  targets: "targets",
  sessions: "sessions",
  authChallenges: "authChallenges",
  accessRequests: "accessRequests",
  passwordResets: "passwordResets",

  // Sales
  customers: "customers",
  vehicles: "vehicles",
  leads: "leads",
  activities: "activities",
  quotations: "quotations",

  // Issuance & Documents
  policies: "policies",
  policyVersions: "policyVersions",
  documents: "documents",
  paymentLinks: "paymentLinks",
  payments: "payments",

  // Servicing
  renewals: "renewals",
  claims: "claims",
  endorsements: "endorsements",

  // Earnings & Commissions
  gridVersions: "gridVersions",
  rateRules: "rateRules",
  allocations: "allocations",
  targetEvents: "targetEvents",

  // Finance & Accounting
  accounts: "accounts",
  journals: "journals",
  obligations: "obligations",
  settlements: "settlements",
  periods: "periods",

  // Usage & Credits
  wallets: "wallets",
  usageEvents: "usageEvents",
  purchases: "purchases",
  extractionJobs: "extractionJobs",

  // Reliability & Audit
  outbox: "outbox",
  inbox: "inbox",
  auditEvents: "auditEvents",
  dailyMetrics: "dailyMetrics",
} as const;

export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS];
