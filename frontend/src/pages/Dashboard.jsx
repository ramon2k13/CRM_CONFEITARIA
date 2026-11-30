import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarHeart, Check, DollarSign, Repeat, ShoppingBag, TrendingUp, UserCheck, Users, Cake } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { api, errMsg, fileUrl, useApi, useRefresh } from "@/lib/api";
import { brl, fmtDate, monthLabel } from "@/lib/format";
import { Avatar, DaysPill, EmptyState, KpiCard, PageHeader, Section } from "@/components/common";
import { WhatsAppButton } from "@/components/WhatsAppButton";

const ContactToday = ({ items }) => {
  const refresh = useRefresh();
  const done = async (id) => {
    await api.post(`/reminders/${id}/complete`);
    toast.success("Lembrete concluído");
    refresh();
  };
  if (!items.length) return <p className="text-sm text-muted-foreground">Ninguém para contatar hoje. Aproveite para criar novos eventos!</p>;
  return (
    <ul className="divide-y">
      {items.map((r) => (
        <li key={r.id} className="flex items-center gap-3 py-3" data-testid={`contact-today-item-${r.id}`}>
          <Avatar name={r.customer_name} />
          <div className="min-w-0 flex-1">
            <Link to={`/customers/${r.customer_id}`} className="block truncate font-semibold hover:text-primary">{r.customer_name}</Link>
            <p className="truncate text-xs text-muted-foreground">{r.event_name}</p>
          </div>
          <DaysPill days={r.days_remaining} />
          <WhatsAppButton compact number={r.customer_whatsapp} customerName={r.customer_name} eventName={r.event_name} reminderId={r.id} testId={`contact-today-whatsapp-${r.id}`} />
          <Button size="icon" variant="outline" className="h-9 w-9 rounded-full" onClick={() => done(r.id)} data-testid={`contact-today-complete-${r.id}`} aria-label="Concluir"><Check className="h-4 w-4" /></Button>
        </li>
      ))}
    </ul>
  );
};

const RevenueChart = ({ data }) => (
  <div className="h-64">
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ left: -10, right: 8, top: 8 }}>
        <defs>
          <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E91E63" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#E91E63" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
        <YAxis tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k` : v)} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
        <Tooltip formatter={(v) => brl(v)} labelFormatter={monthLabel} contentStyle={{ borderRadius: 12, border: "1px solid hsl(var(--border))", background: "hsl(var(--card))" }} />
        <Area type="monotone" dataKey="revenue" name="Faturamento" stroke="#E91E63" strokeWidth={2.5} fill="url(#rev)" />
      </AreaChart>
    </ResponsiveContainer>
  </div>
);

const SampleData = () => {
  const refresh = useRefresh();
  const load = async () => {
    try { await api.post("/tenant/sample-data"); toast.success("Dados de exemplo carregados"); refresh(); } catch (e) { toast.error(errMsg(e)); }
  };
  return <Button onClick={load} className="rounded-full" data-testid="load-sample-data-button">Carregar dados de exemplo</Button>;
};

export default function Dashboard() {
  const { user, tenant, isOwner } = useAuth();
  const { data, isLoading } = useApi("/dashboard");
  if (isLoading || !data) return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[...Array(8)].map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>;
  const k = data.kpis;
  const first = user?.name?.split(" ")[0];

  return (
    <div data-testid="dashboard-page">
      <PageHeader eyebrow={tenant?.name} title={`Olá, ${first}!`} subtitle="Veja quem precisa de um bolo nos próximos dias." />
      {k.total_customers === 0 && (
        <div className="mb-6"><EmptyState icon={Cake} title="Sua confeitaria ainda está vazia" text="Cadastre sua primeira cliente ou carregue dados de exemplo para conhecer o app." action={isOwner && <SampleData />} testId="dashboard-empty" /></div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard icon={CalendarHeart} label="Eventos em 30 dias" value={k.upcoming_events} highlight testId="kpi-upcoming-events" />
        <KpiCard icon={DollarSign} label="Faturamento do mês" value={brl(k.revenue_this_month)} testId="kpi-revenue-month" />
        <KpiCard icon={ShoppingBag} label="Pedidos do mês" value={k.orders_this_month} testId="kpi-orders-month" />
        <KpiCard icon={TrendingUp} label="Ticket médio" value={brl(k.average_ticket)} testId="kpi-average-ticket" />
        <KpiCard icon={Users} label="Total de clientes" value={k.total_customers} testId="kpi-total-customers" />
        <KpiCard icon={UserCheck} label="Clientes ativas" value={k.active_customers} hint="Compraram nos últimos 12 meses" testId="kpi-active-customers" />
        <KpiCard icon={Repeat} label="Clientes que voltaram" value={k.returning_customers} hint="2 pedidos ou mais" testId="kpi-returning-customers" />
        <Link to="/reminders" className="card-soft flex flex-col justify-between bg-secondary/60 p-4 transition-transform hover:-translate-y-0.5 sm:p-5" data-testid="kpi-reminders-link">
          <span className="text-xs font-medium text-secondary-foreground">Lembretes de hoje</span>
          <span className="num font-display text-2xl font-bold text-primary sm:text-[28px]">{data.contact_today.length}</span>
          <span className="text-xs font-semibold text-primary">Abrir central →</span>
        </Link>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <Section title="Contatar hoje" testId="widget-contact-today" action={<Link to="/reminders" className="text-sm font-semibold text-primary">Ver todos</Link>}>
          <ContactToday items={data.contact_today} />
        </Section>
        <Section title="Próximos eventos" testId="widget-upcoming-events">
          <ul className="space-y-3">
            {data.upcoming_events.length === 0 && <p className="text-sm text-muted-foreground">Nenhum evento nos próximos 60 dias.</p>}
            {data.upcoming_events.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{e.event_name}</p>
                  <p className="truncate text-xs text-muted-foreground">{e.customer_name} · {fmtDate(e.next_date)}</p>
                </div>
                <span className="num shrink-0 text-right text-xs font-semibold text-primary">{e.days_remaining === 0 ? "Hoje" : `${e.days_remaining} dias`}<br /><span className="font-normal text-muted-foreground">restantes</span></span>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <Section title="Faturamento mensal" testId="widget-sales-chart"><RevenueChart data={data.monthly_revenue} /></Section>
        <Section title="Últimos pedidos" testId="widget-recent-orders" action={<Link to="/orders" className="text-sm font-semibold text-primary">Ver todos</Link>}>
          <ul className="space-y-3">
            {data.recent_orders.map((o) => (
              <li key={o.id} className="flex items-center gap-3">
                {o.cover ? <img src={fileUrl(o.cover)} alt="" className="h-12 w-12 rounded-xl object-cover" /> : <span className="grid h-12 w-12 place-items-center rounded-xl bg-secondary text-primary"><Cake className="h-5 w-5" /></span>}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{o.customer_name}</p>
                  <p className="truncate text-xs text-muted-foreground">{o.product_category} · {fmtDate(o.order_date)}</p>
                </div>
                <span className="num text-sm font-semibold">{brl(o.total_value)}</span>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  );
}
