import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { BarChart3, Bell, BellRing, CalendarHeart, CreditCard, LayoutDashboard, LogOut, Menu, Moon, Plus, Settings, ShoppingBag, Sparkles, Sun, Users, UserPlus } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { useQuickAdd } from "@/context/QuickAdd";
import { api, useApi, useRefresh } from "@/lib/api";
import { Avatar } from "@/components/common";

const NAV = [
  { to: "/dashboard", label: "Início", icon: LayoutDashboard },
  { to: "/reminders", label: "Lembretes", icon: BellRing, badge: true },
  { to: "/customers", label: "Clientes", icon: Users },
  { to: "/events", label: "Eventos", icon: CalendarHeart },
  { to: "/orders", label: "Pedidos", icon: ShoppingBag },
  { to: "/analytics", label: "Análises", icon: BarChart3, owner: true },
  { to: "/insights", label: "IA Insights", icon: Sparkles, owner: true },
  { to: "/billing", label: "Planos", icon: CreditCard, owner: true },
  { to: "/access-requests", label: "Solicitações", icon: UserPlus, owner: true },
  { to: "/settings", label: "Configurações", icon: Settings },
];
const MOBILE = ["/dashboard", "/reminders", "/customers", "/orders"];

export const ThemeToggle = () => {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button variant="ghost" size="icon" className="rounded-full" data-testid="theme-toggle-button" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} aria-label="Alternar tema">
      {resolvedTheme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </Button>
  );
};

const Brand = ({ tenant }) => (
  <div className="flex items-center gap-3">
    <img
      src="/icon-192.png"
      alt="Doce Recall"
      className="h-10 w-10 rounded-xl"
    />

    <div className="leading-tight">
      <p
        className="font-display text-[15px] font-bold"
        data-testid="tenant-name"
      >
        {tenant?.name || "Doce Recall"}
      </p>

      <p className="text-[11px] text-muted-foreground">
        Doce Recall
      </p>
    </div>
  </div>
);

const Notifications = () => {
  const { data } = useApi("/notifications");
  const refresh = useRefresh();
  const readAll = async () => { await api.post("/notifications/read-all"); refresh(); };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative rounded-full" data-testid="notifications-button" aria-label="Notificações">
          <Bell className="h-5 w-5" />
          {data?.unread > 0 && <span data-testid="notifications-unread-count" className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">{data.unread}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 rounded-2xl p-0" data-testid="notifications-panel">
        <div className="flex items-center justify-between border-b p-3">
          <p className="font-display font-semibold">Notificações</p>
          <button className="text-xs font-semibold text-primary" onClick={readAll} data-testid="notifications-read-all-button">Marcar como lidas</button>
        </div>
        <div className="max-h-80 overflow-y-auto">
          {(data?.items || []).length === 0 && <p className="p-4 text-sm text-muted-foreground">Nenhuma notificação.</p>}
          {(data?.items || []).map((n) => (
            <NavLink to="/reminders" key={n.id} className={`block border-b p-3 text-sm last:border-0 hover:bg-muted ${n.read ? "" : "bg-secondary/50"}`}>
              <p className="font-semibold">{n.title}</p>
              <p className="text-xs text-muted-foreground">{n.body}</p>
            </NavLink>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
};

const QuickAddMenu = () => {
  const open = useQuickAdd();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button className="h-10 rounded-full px-4 shadow-md shadow-primary/25" data-testid="quick-add-button"><Plus className="h-4 w-4 sm:mr-1" /><span className="hidden sm:inline">Novo</span></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="rounded-xl">
        <DropdownMenuItem onClick={() => open("order")} data-testid="quick-add-order">Novo pedido</DropdownMenuItem>
        <DropdownMenuItem onClick={() => open("customer")} data-testid="quick-add-customer">Nova cliente</DropdownMenuItem>
        <DropdownMenuItem onClick={() => open("event")} data-testid="quick-add-event">Novo evento</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const UserMenu = () => {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button data-testid="user-menu-button" className="rounded-full ring-offset-2 focus:ring-2 focus:ring-primary">
          {user?.picture ? <img src={user.picture} alt="" className="h-9 w-9 rounded-full object-cover" /> : <Avatar name={user?.name} size="h-9 w-9" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 rounded-xl">
        <DropdownMenuLabel>
          <p className="truncate text-sm">{user?.name}</p>
          <p className="text-xs font-normal text-muted-foreground" data-testid="user-role-label">{user?.role === "owner" ? "Proprietária" : "Equipe"}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => nav("/settings")}>Configurações</DropdownMenuItem>
        <DropdownMenuItem onClick={async () => { await logout(); nav("/"); }} data-testid="logout-button"><LogOut className="mr-2 h-4 w-4" />Sair</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const navCls = ({ isActive }) =>
  `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${isActive ? "bg-primary text-white shadow-md shadow-primary/20" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`;

export default function AppShell() {
  const { tenant, isOwner } = useAuth();
  const { data: counts } = useApi("/reminders/counts");
  const items = NAV.filter((n) => !n.owner || isOwner);
  const badge = counts ? counts.today + counts.missed : 0;

  return (
    <div className="soft-bg min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-card/70 p-4 backdrop-blur-xl md:flex">
        <div className="mb-8 px-2 pt-2"><Brand tenant={tenant} /></div>
        <nav className="flex flex-1 flex-col gap-1">
          {items.map(({ to, label, icon: Icon, badge: hasBadge }) => (
            <NavLink key={to} to={to} className={navCls} data-testid={`sidebar-link-${to.slice(1)}`}>
              <Icon className="h-[18px] w-[18px]" />
              <span className="flex-1">{label}</span>
              {hasBadge && badge > 0 && <span className="num rounded-full bg-warning px-2 text-[11px] font-bold text-white">{badge}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="rounded-2xl bg-gradient-to-br from-secondary to-blossom/40 p-4 text-sm">
          <p className="font-display font-semibold text-secondary-foreground">Lembretes inteligentes</p>
          <p className="mt-1 text-xs text-muted-foreground">60, 30, 15 e 7 dias antes de cada data especial.</p>
        </div>
      </aside>

      <div className="md:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b bg-background/75 px-4 py-3 backdrop-blur-xl sm:px-6">
          <div className="md:hidden"><Brand tenant={tenant} /></div>
          <div className="hidden md:block" />
          <div className="flex items-center gap-1.5">
            <QuickAddMenu />
            <Notifications />
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 md:pb-12 lg:px-10">
          <Outlet />
        </main>
      </div>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t bg-card/90 backdrop-blur-xl md:hidden" data-testid="mobile-bottom-nav">
        <div className="grid h-16 grid-cols-5">
          {MOBILE.map((to) => {
            const n = NAV.find((x) => x.to === to);
            return (
              <NavLink key={to} to={to} data-testid={`bottom-nav-${to.slice(1)}`} className={({ isActive }) => `relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${isActive ? "text-primary" : "text-muted-foreground"}`}>
                <n.icon className="h-5 w-5" />
                {n.label}
                {n.badge && badge > 0 && <span className="absolute right-[22%] top-2 h-2 w-2 rounded-full bg-warning" />}
              </NavLink>
            );
          })}
          <NavLink to="/menu" data-testid="bottom-nav-menu" className={({ isActive }) => `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${isActive ? "text-primary" : "text-muted-foreground"}`}>
            <Menu className="h-5 w-5" />Mais
          </NavLink>
        </div>
      </nav>
    </div>
  );
}

export { NAV };
