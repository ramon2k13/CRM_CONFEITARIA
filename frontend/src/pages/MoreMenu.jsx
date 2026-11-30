import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, LogOut } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { NAV, ThemeToggle } from "@/components/AppShell";
import { PageHeader } from "@/components/common";

export default function MoreMenu() {
  const { isOwner, logout } = useAuth();
  const nav = useNavigate();
  const items = NAV.filter((n) => !n.owner || isOwner);
  return (
    <div data-testid="more-menu-page">
      <PageHeader title="Menu" />
      <div className="card-soft divide-y overflow-hidden">
        {items.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className="flex items-center gap-3 px-4 py-4 hover:bg-muted" data-testid={`menu-link-${to.slice(1)}`}>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-secondary text-primary"><Icon className="h-4 w-4" /></span>
            <span className="flex-1 font-medium">{label}</span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>
        ))}
        <div className="flex items-center justify-between px-4 py-3"><span className="font-medium">Tema claro / escuro</span><ThemeToggle /></div>
        <button onClick={async () => { await logout(); nav("/"); }} className="flex w-full items-center gap-3 px-4 py-4 text-left text-destructive" data-testid="menu-logout-button">
          <LogOut className="h-4 w-4" />Sair
        </button>
      </div>
    </div>
  );
}
