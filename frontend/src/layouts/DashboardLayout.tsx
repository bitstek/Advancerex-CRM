import { Bell, LogOut, Menu, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import Avatar from "../components/ui/Avatar";
import Badge from "../components/ui/Badge";
import { useApp } from "../context/AppContext";
import { logoutV2 } from "../services/auth.service";
import { ALL_NAV_ITEMS, NAV_GROUPS } from "../routes/navigation";
import { cn } from "../utils/cn";
import { APP_NAME } from "../utils/constants";

export default function DashboardLayout() {
  const { user, setUser } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const activeNav = ALL_NAV_ITEMS.find((item) =>
    location.pathname.startsWith(item.path)
  );

  async function handleSignOut() {
    if (user?.csrf) {
      try {
        await logoutV2(user.csrf);
      } catch {
        // Clear local state regardless
      }
    }
    setUser(null);
    navigate("/login");
  }

  const sidebarContent = (
    <div className="flex h-full flex-col text-slate-200">
      <div className="flex h-16 shrink-0 items-center justify-between px-5">
        <Logo variant="light" />
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X size={18} />
        </button>
      </div>

      <div className="px-4 pb-3">
        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-300">
            Broker Workspace
          </p>
          <p className="mt-0.5 truncate text-xs font-semibold text-white">
            {user?.brokerName ?? APP_NAME}
          </p>
        </div>
      </div>

      <nav
        aria-label="Primary navigation"
        className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 py-2"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.id}>
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-300/80">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <NavLink
                      to={item.path}
                      className={({ isActive }) =>
                        cn(
                          "group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors",
                          isActive
                            ? "bg-accent-600 text-white shadow-sm"
                            : "text-slate-300 hover:bg-white/8 hover:text-white"
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            size={16}
                            className={cn(
                              "shrink-0",
                              isActive
                                ? "text-white"
                                : "text-slate-400 group-hover:text-slate-200"
                            )}
                          />
                          <span className="truncate">{item.label}</span>
                          {item.badge && (
                            <span className="ml-auto rounded-full bg-accent-500 px-2 py-0.5 text-[10px] font-semibold text-white">
                              {item.badge}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {user && (
        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-2.5 rounded-xl bg-white/5 px-3 py-2.5">
            <Avatar name={user.name} size="sm" tone="amber" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-brand-200">{user.role}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas">
      {/* Desktop 240px navigation rail */}
      <aside className="sidebar-surface hidden w-[240px] shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="sidebar-surface relative z-10 w-[260px] max-w-[85vw]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md transition-colors sm:px-6 lg:px-8 dark:border-slate-800 dark:bg-slate-950/85">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu size={20} />
            </button>
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {activeNav?.label ?? "Workspace"}
              </span>
              {activeNav && (
                <Badge tone="neutral" className="hidden sm:inline-flex">
                  {activeNav.phase}
                </Badge>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-400 md:flex dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500">
              <Search size={14} />
              <span>Quick search (Phase 5)</span>
            </div>
            <ThemeToggle />
            <button
              type="button"
              aria-label="Notifications"
              className="relative rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <Bell size={18} />
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-accent-500" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
