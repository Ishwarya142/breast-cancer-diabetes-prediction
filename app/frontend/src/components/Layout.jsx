import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import {
  Activity, LogOut, LayoutDashboard, FlaskConical, GitCompareArrows, ScrollText,
} from "lucide-react";
import { Button } from "../components/ui/button";

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const onLogout = () => {
    logout();
    navigate("/login");
  };

  const linkBase =
    "px-3 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2";
  const linkInactive =
    "text-clinic-ink/65 hover:text-clinic-ink hover:bg-clinic-stone";
  const linkActive = "text-clinic-ink bg-white shadow-sm";

  return (
    <div className="app-shell" data-testid="app-shell">
      <header
        className="sticky top-0 z-40 border-b border-clinic-ink/10 bg-clinic-paper/85 backdrop-blur-md"
        data-testid="app-header"
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <Link
            to="/"
            className="flex items-center gap-2"
            data-testid="brand-link"
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-clinic-ink text-white">
              <Activity className="h-5 w-5" strokeWidth={2.2} />
            </span>
            <div className="leading-tight">
              <div className="font-heading text-base font-semibold text-clinic-ink">
                Clinical Copilot
              </div>
              <div className="text-[11px] uppercase tracking-[0.18em] text-clinic-ink/55">
                AI Decision Support
              </div>
            </div>
          </Link>

          <nav
            className="hidden items-center gap-1 rounded-xl border border-clinic-ink/10 bg-clinic-stone/70 p-1 lg:flex"
            data-testid="primary-nav"
          >
            <NavLink to="/" end className={({ isActive }) => `${linkBase} ${isActive ? linkActive : linkInactive}`} data-testid="nav-dashboard">
              <LayoutDashboard className="h-4 w-4" /> Dashboard
            </NavLink>
            <NavLink to="/predict" className={({ isActive }) => `${linkBase} ${isActive ? linkActive : linkInactive}`} data-testid="nav-predict">
              <FlaskConical className="h-4 w-4" /> Assess
            </NavLink>
            <NavLink to="/compare" className={({ isActive }) => `${linkBase} ${isActive ? linkActive : linkInactive}`} data-testid="nav-compare">
              <GitCompareArrows className="h-4 w-4" /> Compare
            </NavLink>
            <NavLink to="/audit" className={({ isActive }) => `${linkBase} ${isActive ? linkActive : linkInactive}`} data-testid="nav-audit">
              <ScrollText className="h-4 w-4" /> Audit
            </NavLink>
          </nav>

          <div className="flex items-center gap-3" data-testid="user-area">
            <div className="hidden text-right md:block">
              <div className="text-sm font-medium text-clinic-ink">{user?.name}</div>
              <div className="text-xs text-clinic-ink/55 capitalize">
                {user?.role || "doctor"} · {user?.email}
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={onLogout}
              className="text-clinic-ink/70 hover:text-clinic-ink"
              data-testid="logout-button"
            >
              <LogOut className="mr-1.5 h-4 w-4" /> Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-10">{children}</main>

      <footer className="border-t border-clinic-ink/10 bg-clinic-paper py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-6 text-xs text-clinic-ink/55 md:flex-row md:items-center">
          <p>
            Clinical Copilot · Decision support tool · Not a substitute for
            professional medical advice.
          </p>
          <p>Image scan analysis is mocked — full CNN integration on the roadmap.</p>
        </div>
      </footer>
    </div>
  );
}
