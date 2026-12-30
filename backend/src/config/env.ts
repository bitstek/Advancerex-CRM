import "dotenv/config";

const port = Number(process.env.PORT ?? 5000);

if (!Number.isInteger(port) || port <= 0) {
  throw new Error(`Invalid PORT value: ${process.env.PORT}`);
}

const nodeEnv = process.env.NODE_ENV ?? "development";

export const env = {
  nodeEnv,
  port,
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  appBaseUrl: (process.env.APP_BASE_URL?.trim() || "http://localhost:5173").replace(/\/+$/, ""),
  mongodbUri: process.env.MONGODB_URI?.trim() ?? "",
  mongodbDbName: process.env.MONGODB_DB_NAME?.trim() || "advancerex",
  defaultBrokerSlug: (process.env.DEFAULT_BROKER_SLUG?.trim() || "rex").toLowerCase(),
  sessionCookieName: process.env.SESSION_COOKIE_NAME?.trim() || "advx_session",
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS ?? 24),
  mfaChallengeTtlSeconds: Number(process.env.MFA_CHALLENGE_TTL_SECONDS ?? 300),
  cookieSecure: process.env.COOKIE_SECURE
    ? process.env.COOKIE_SECURE === "true"
    : nodeEnv === "production",
  smtpHost: process.env.SMTP_HOST?.trim() ?? "",
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpSecure: process.env.SMTP_SECURE === "true",
  smtpUser: process.env.SMTP_USER?.trim() ?? "",
  smtpPass: process.env.SMTP_PASS?.trim() ?? "",
  smtpFrom: process.env.SMTP_FROM?.trim() || "Advancerex <no-reply@advancerex.com>",
  paymentWebhookSecret: process.env.PAYMENT_WEBHOOK_SECRET?.trim() ?? "",
} as const;
