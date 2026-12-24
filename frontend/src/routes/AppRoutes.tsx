import {
  createBrowserRouter,
  Navigate,
  RouterProvider,
} from "react-router-dom";

import { useApp } from "../context/AppContext";
import DashboardLayout from "../layouts/DashboardLayout";
import DashboardPage from "../pages/DashboardPage";
import LoginPage from "../pages/LoginPage";
import ModulePlaceholderPage from "../pages/ModulePlaceholderPage";
import NotFoundPage from "../pages/NotFoundPage";
import PlatformBrokersPage from "../pages/PlatformBrokersPage";
import TeamHierarchyPage from "../pages/TeamHierarchyPage";
import UsersRolesPage from "../pages/UsersRolesPage";
import { ALL_NAV_ITEMS } from "./navigation";

function RootRedirect() {
  const { user } = useApp();
  return <Navigate to={user ? "/dashboard" : "/login"} replace />;
}

const IMPLEMENTED_IDS = new Set([
  "dashboard",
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
  { path: "/login", element: <LoginPage /> },
  {
    element: <DashboardLayout />,
    children: [
      { path: "dashboard", element: <DashboardPage /> },
      { path: "platform/brokers", element: <PlatformBrokersPage /> },
      { path: "settings/team", element: <TeamHierarchyPage /> },
      { path: "settings/users", element: <UsersRolesPage /> },
      ...moduleRoutes,
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);

export default function AppRoutes() {
  return <RouterProvider router={router} />;
}
