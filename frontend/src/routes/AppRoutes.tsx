import {
  createBrowserRouter,
  Navigate,
  Outlet,
  RouterProvider,
} from "react-router-dom";

import { useApp } from "../context/AppContext";
import DashboardLayout from "../layouts/DashboardLayout";
import ActivatePage from "../pages/ActivatePage";
import DashboardPage from "../pages/DashboardPage";
import CustomersPage from "../pages/CustomersPage";
import DocumentsPage from "../pages/DocumentsPage";
import PoliciesPage from "../pages/PoliciesPage";
import RenewalsPage from "../pages/RenewalsPage";
import ClaimsPage from "../pages/ClaimsPage";
import EndorsementsPage from "../pages/EndorsementsPage";
import CommissionsPage from "../pages/CommissionsPage";
import SettlementsPage from "../pages/SettlementsPage";
import UsageCreditsPage from "../pages/UsageCreditsPage";
import ReportsPage from "../pages/ReportsPage";
import IssuanceQueuePage from "../pages/IssuanceQueuePage";
import LeadsPage from "../pages/LeadsPage";
import LoginPage from "../pages/LoginPage";
import ModulePlaceholderPage from "../pages/ModulePlaceholderPage";
import NotFoundPage from "../pages/NotFoundPage";
import PlatformBrokersPage from "../pages/PlatformBrokersPage";
import QuotationsPage from "../pages/QuotationsPage";
import TeamHierarchyPage from "../pages/TeamHierarchyPage";
import UsersRolesPage from "../pages/UsersRolesPage";
import { ALL_NAV_ITEMS } from "./navigation";

function RootRedirect() {
  const { user, authLoading } = useApp();
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-slate-500">
        Checking workspace session...
      </div>
    );
  }
  return <Navigate to={user ? "/dashboard" : "/login"} replace />;
}

function RequireAuth() {
  const { user, authLoading } = useApp();
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-slate-500">
        Checking workspace session...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}

function RedirectIfAuthenticated() {
  const { user, authLoading } = useApp();
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] text-sm text-slate-500">
        Checking workspace session...
      </div>
    );
  }
  if (user) {
    return <Navigate to="/dashboard" replace />;
  }
  return <LoginPage />;
}

const IMPLEMENTED_IDS = new Set([
  "dashboard",
  "customers",
  "leads",
  "quotations",
  "issuance",
  "documents",
  "policies",
  "renewals",
  "claims",
  "endorsements",
  "commissions",
  "settlements",
  "usage",
  "reports",
  "platform-brokers",
  "team",
  "users",
]);

const moduleRoutes = ALL_NAV_ITEMS.filter(
  (item) => !IMPLEMENTED_IDS.has(item.id)
).map((item) => ({
  path: item.path.replace(/^\//, ""),
  element: <ModulePlaceholderPage item={item} />,
}));

const router = createBrowserRouter([
  { path: "/", element: <RootRedirect /> },
  { path: "/login", element: <RedirectIfAuthenticated /> },
  { path: "/activate", element: <ActivatePage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <DashboardLayout />,
        children: [
          { path: "dashboard", element: <DashboardPage /> },
          { path: "customers", element: <CustomersPage /> },
          { path: "leads", element: <LeadsPage /> },
          { path: "quotations", element: <QuotationsPage /> },
          { path: "issuance", element: <IssuanceQueuePage /> },
          { path: "documents", element: <DocumentsPage /> },
          { path: "policies", element: <PoliciesPage /> },
          { path: "renewals", element: <RenewalsPage /> },
          { path: "claims", element: <ClaimsPage /> },
          { path: "endorsements", element: <EndorsementsPage /> },
          { path: "commissions", element: <CommissionsPage /> },
          { path: "settlements", element: <SettlementsPage /> },
          { path: "usage", element: <UsageCreditsPage /> },
          { path: "reports", element: <ReportsPage /> },
          { path: "platform/brokers", element: <PlatformBrokersPage /> },
          { path: "settings/team", element: <TeamHierarchyPage /> },
          { path: "settings/users", element: <UsersRolesPage /> },
          ...moduleRoutes,
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);

export default function AppRoutes() {
  return <RouterProvider router={router} />;
}
