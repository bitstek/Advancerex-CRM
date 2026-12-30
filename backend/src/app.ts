import cors from "cors";
import express from "express";

import { env } from "./config/env.js";
import { checkDatabaseHealth } from "./db/client.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";
import { notFoundMiddleware } from "./middlewares/not-found.middleware.js";

import claimsRoutes, { v2ClaimsRouter } from "./modules/claims/claims.routes.js";
import commissionsRoutes, { v2CommissionsRouter } from "./modules/commissions/commissions.routes.js";
import customersRoutes, { v2CustomersRouter } from "./modules/customers/customers.routes.js";
import documentsRoutes, { v2DocumentsRouter } from "./modules/documents/documents.routes.js";
import financeRoutes, { v2FinanceRouter } from "./modules/finance/finance.routes.js";
import leadsRoutes, { v2LeadsRouter } from "./modules/leads/leads.routes.js";
import organisationRoutes, { v2OrganisationRouter } from "./modules/organisation/organisation.routes.js";
import paymentsRoutes, {
  v2PaymentEventsRouter,
  v2PaymentsRouter,
} from "./modules/payments/payments.routes.js";
import policiesRoutes, { v2PoliciesRouter } from "./modules/policies/policies.routes.js";
import quotationsRoutes, { v2QuotationsRouter } from "./modules/quotations/quotations.routes.js";
import renewalsRoutes, { v2RenewalsRouter } from "./modules/renewals/renewals.routes.js";
import reportsRoutes, { v2ReportsRouter } from "./modules/reports/reports.routes.js";
import usersRoutes, { v2UsersRouter } from "./modules/users/users.routes.js";
import walletsRoutes, { v2WalletsRouter } from "./modules/wallets/wallets.routes.js";
import brokersRoutes, { v2BrokersRouter } from "./modules/brokers/brokers.routes.js";
import authRoutes, { v2AuthRouter } from "./modules/auth/auth.routes.js";

const app = express();

app.use(
  cors({
    origin: env.corsOrigin
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/api/health", async (_req, res) => {
  const database = await checkDatabaseHealth();
  res.json({
    success: true,
    data: {
      status: "ok",
      service: "advancerex-backend",
      database,
      timestamp: new Date().toISOString(),
    },
  });
});

const moduleRoutes = {
  auth: authRoutes,
  brokers: brokersRoutes,
  users: usersRoutes,
  organisation: organisationRoutes,
  customers: customersRoutes,
  leads: leadsRoutes,
  quotations: quotationsRoutes,
  payments: paymentsRoutes,
  documents: documentsRoutes,
  policies: policiesRoutes,
  renewals: renewalsRoutes,
  claims: claimsRoutes,
  commissions: commissionsRoutes,
  finance: financeRoutes,
  wallets: walletsRoutes,
  reports: reportsRoutes,
};

for (const [name, router] of Object.entries(moduleRoutes)) {
  app.use(`/api/${name}`, router);
}

// V2 API surface (Section 14)
// Public webhook & auth routes must be mounted before authenticated /v2 routers
app.use("/v2", v2PaymentEventsRouter);
app.use("/v2", v2AuthRouter);
app.use("/v2", v2BrokersRouter);
app.use("/v2", v2UsersRouter);
app.use("/v2", v2OrganisationRouter);
app.use("/v2", v2CustomersRouter);
app.use("/v2", v2LeadsRouter);
app.use("/v2", v2QuotationsRouter);
app.use("/v2", v2PaymentsRouter);
app.use("/v2", v2DocumentsRouter);
app.use("/v2", v2PoliciesRouter);
app.use("/v2", v2RenewalsRouter);
app.use("/v2", v2ClaimsRouter);
app.use("/v2", v2CommissionsRouter);
app.use("/v2", v2FinanceRouter);
app.use("/v2", v2WalletsRouter);
app.use("/v2", v2ReportsRouter);

app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;
