import {
  Bell,
  ChevronDown,
  ChevronsUpDown,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import Avatar from "../components/ui/Avatar";
import Badge from "../components/ui/Badge";
import { useApp } from "../context/AppContext";
import { ALL_NAV_ITEMS, NAV_GROUPS } from "../routes/navigation";
import { logoutV2 } from "../services/auth.service";
import { cn } from "../utils/cn";
import { APP_NAME } from "../utils/constants";

export default function DashboardLayout() {
  const { user, setUser } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem("advancerex-sidebar-collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpQuery, setJumpQuery] = useState("");

  const createRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const jumpInputRef = useRef<HTMLInputElement>(null);

  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileOpen(false);
    setCreateOpen(false);
    setUserMenuOpen(false);
    setJumpOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setJumpQuery("");
        setJumpOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setCreateOpen(false);
        setUserMenuOpen(false);
        setJumpOpen(false);
      }
    }

    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (createRef.current && !createRef.current.contains(target)) {
        setCreateOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    if (jumpOpen) {
      window.setTimeout(() => jumpInputRef.current?.focus(), 30);
    }
  }, [jumpOpen]);

  const activeNav = ALL_NAV_ITEMS.find((item) =>
    location.pathname.startsWith(item.path)
  );
  const activeGroup =
    NAV_GROUPS.find((g) => g.items.some((i) => i.id === activeNav?.id)) ??
    NAV_GROUPS[0];
  const ActiveIcon = activeNav?.icon ?? activeGroup.items[0].icon;

  const jumpResults = useMemo(() => {
    const q = jumpQuery.trim().toLowerCase();
    if (!q) return ALL_NAV_ITEMS;
    return ALL_NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.phase.toLowerCase().includes(q) ||
        item.path.toLowerCase().includes(q)
    );
  }, [jumpQuery]);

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

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(
          "advancerex-sidebar-collapsed",
          String(next)
        );
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  function renderSidebar(isCollapsed: boolean, showCollapseFooter: boolean) {
    return (
      <div className="flex h-full flex-col text-[#475569] dark:text-slate-200">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3.5 lg:hidden dark:border-slate-800">
          <Logo variant="dark" />
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-200/70 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <nav
          aria-label="Primary navigation"
          className={cn(
            "scrollbar-thin flex-1 space-y-5 overflow-y-auto py-4",
            isCollapsed ? "px-2" : "px-3"
          )}
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.id}>
              {!isCollapsed && (
                <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#64748B] dark:text-slate-400">
                  {group.label}
                </p>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.id}>
                      <NavLink
                        to={item.path}
                        title={isCollapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            "group flex items-center rounded-xl py-2 text-[13px] font-medium transition-colors",
                            isCollapsed
                              ? "justify-center px-2"
                              : "gap-2.5 px-3",
                            isActive
                              ? "bg-[#1E4D8C] text-white shadow-sm"
                              : "text-[#475569] hover:bg-[#EFF5FF] hover:text-[#1E4D8C] dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white"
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
                                  : "text-[#64748B] group-hover:text-[#1E4D8C] dark:text-slate-400 dark:group-hover:text-slate-200"
                              )}
                            />
                            {!isCollapsed && (
                              <span className="truncate">{item.label}</span>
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

        {/* Fixed Collapse / Expand footer */}
        {showCollapseFooter && (
          <div className="shrink-0 border-t border-[#E2E8F0] p-2.5 dark:border-slate-800">
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              className={cn(
                "flex w-full items-center rounded-xl py-2 text-[13px] font-medium text-[#475569] transition-colors hover:bg-[#EFF5FF] hover:text-[#1E4D8C] dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white",
                isCollapsed ? "justify-center px-2" : "gap-2.5 px-3"
              )}
            >
              {isCollapsed ? (
                <PanelLeftOpen size={16} />
              ) : (
                <>
                  <PanelLeftClose size={16} />
                  <span>Collapse</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      {/* Full-width top header */}
      <header className="sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white/95 px-3 backdrop-blur-md transition-colors sm:px-5 dark:border-slate-800 dark:bg-slate-950/90">
        {/* Left: Mobile menu + Brand + Divider + Broker + Module breadcrumb */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
            className="rounded-xl p-2 text-[#475569] hover:bg-[#EFF5FF] hover:text-[#1E4D8C] lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Menu size={20} />
          </button>

          <NavLink
            to="/dashboard"
            className="flex shrink-0 items-center gap-2.5 pr-1"
          >
            <Logo variant="dark" showWordmark={false} />
            <div className="hidden leading-tight sm:block">
              <p className="text-[15px] font-bold tracking-tight text-[#1E4D8C] dark:text-[#60A5FA]">
                {APP_NAME}
              </p>
              <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                {user?.brokerSlug ?? "workspace"}
              </p>
            </div>
          </NavLink>

          <span
            aria-hidden="true"
            className="hidden h-6 w-px bg-[#E2E8F0] md:block dark:bg-slate-800"
          />

          {/* Workspace chip */}
          <div className="hidden items-center gap-2 rounded-xl px-2 py-1 text-sm font-medium text-[#0F172A] md:flex dark:text-slate-100">
            <Avatar
              name={user?.brokerName ?? APP_NAME}
              size="sm"
              tone="amber"
              className="h-7 w-7 rounded-lg text-[10px]"
            />
            <span className="max-w-[140px] truncate text-[13px] font-semibold">
              {user?.brokerName ?? APP_NAME}
            </span>
            <ChevronsUpDown size={13} className="text-[#64748B]" />
          </div>

          <span
            aria-hidden="true"
            className="hidden text-sm text-[#CBD5E1] sm:block dark:text-slate-700"
          >
            /
          </span>

          {/* Active module breadcrumb */}
          <button
            type="button"
            onClick={() => {
              setJumpQuery("");
              setJumpOpen(true);
            }}
            className="flex min-w-0 items-center gap-2 rounded-xl px-2 py-1.5 text-[13px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] dark:text-slate-100 dark:hover:bg-slate-900"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#1E4D8C] text-white">
              <ActiveIcon size={13} />
            </span>
            <span className="truncate">{activeNav?.label ?? "Dashboard"}</span>
            <ChevronDown size={13} className="shrink-0 text-[#64748B]" />
          </button>
        </div>

        {/* Center: Search or jump to... */}
        <button
          type="button"
          onClick={() => {
            setJumpQuery("");
            setJumpOpen(true);
          }}
          className="hidden h-10 w-full max-w-md items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-xs text-[#64748B] transition-colors hover:border-[#93C5FD] hover:bg-white md:flex dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-slate-700"
        >
          <span className="flex items-center gap-2">
            <Search size={14} />
            <span>Search or jump to...</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#475569] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Ctrl
            </kbd>
            <kbd className="rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#475569] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              K
            </kbd>
          </span>
        </button>

        {/* Right: + Create, Bell, ThemeToggle, User Avatar */}
        <div className="flex shrink-0 items-center gap-2">
          {/* + Create dropdown */}
          <div className="relative" ref={createRef}>
            <button
              type="button"
              onClick={() => setCreateOpen((prev) => !prev)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1E4D8C] px-3.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#173C6E]"
            >
              <Plus size={15} />
              <span className="hidden sm:inline">Create</span>
            </button>

            {createOpen && (
              <div className="absolute right-0 mt-2 w-52 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-lift dark:border-slate-800 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => navigate("/customers")}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#0F172A] hover:bg-[#EFF5FF] hover:text-[#1E4D8C] dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Users size={14} />
                  New Customer
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/leads")}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#0F172A] hover:bg-[#EFF5FF] hover:text-[#1E4D8C] dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <UserPlus size={14} />
                  New Lead
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/settings/users")}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#0F172A] hover:bg-[#EFF5FF] hover:text-[#1E4D8C] dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Plus size={14} />
                  Invite Team Member
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label="Notifications"
            className="relative rounded-xl p-2 text-[#475569] transition-colors hover:bg-[#EFF5FF] hover:text-[#1E4D8C] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <Bell size={18} />
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#D97706]" />
          </button>

          <ThemeToggle />

          {/* User Avatar + Menu */}
          {user && (
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                aria-label="Account menu"
                className="rounded-full transition-transform hover:scale-[1.03]"
              >
                <Avatar name={user.name} size="sm" tone="amber" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-lift dark:border-slate-800 dark:bg-slate-900">
                  <div className="border-b border-[#E2E8F0] px-2.5 pb-2.5 pt-1 dark:border-slate-800">
                    <p className="truncate text-xs font-semibold text-[#0F172A] dark:text-white">
                      {user.name}
                    </p>
                    <p className="truncate text-[11px] text-[#64748B] dark:text-slate-400">
                      {user.email}
                    </p>
                    <Badge tone="accent" className="mt-2">
                      {user.role}
                    </Badge>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="mt-1.5 flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                  >
                    <LogOut size={14} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Body: Left sidebar + main content */}
      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "sidebar-surface hidden shrink-0 border-r border-[#E2E8F0] transition-[width] duration-200 lg:sticky lg:top-16 lg:block lg:h-[calc(100vh-4rem)] dark:border-slate-800",
            collapsed ? "w-[72px]" : "w-[240px]"
          )}
        >
          {renderSidebar(collapsed, true)}
        </aside>

        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside className="sidebar-surface relative z-10 w-[260px] max-w-[85vw] border-r border-[#E2E8F0] dark:border-slate-800">
              {renderSidebar(false, false)}
            </aside>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>

      {/* Ctrl+K Quick Jump Modal */}
      {jumpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-20 sm:p-6 sm:pt-24"
          role="dialog"
          aria-modal="true"
          aria-label="Quick jump"
        >
          <div
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setJumpOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-lift dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2.5 border-b border-[#E2E8F0] px-4 py-3 dark:border-slate-800">
              <Search size={16} className="text-[#64748B]" />
              <input
                ref={jumpInputRef}
                type="text"
                value={jumpQuery}
                onChange={(e) => setJumpQuery(e.target.value)}
                placeholder="Jump to Customers, Leads, Hierarchy, Brokers..."
                className="w-full bg-transparent text-sm text-[#0F172A] outline-none placeholder:text-[#64748B] dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => setJumpOpen(false)}
                className="rounded-lg px-2 py-1 text-[11px] font-medium text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Esc
              </button>
            </div>
            <div className="scrollbar-thin max-h-72 overflow-y-auto p-2">
              {jumpResults.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#64748B]">
                  No matching screens found.
                </p>
              ) : (
                jumpResults.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setJumpOpen(false);
                        navigate(item.path);
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-[#EFF5FF] hover:text-[#1E4D8C] dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <span className="flex items-center gap-2.5 font-medium">
                        <Icon size={15} className="text-[#64748B]" />
                        {item.label}
                      </span>
                      <Badge tone="neutral">{item.phase}</Badge>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
