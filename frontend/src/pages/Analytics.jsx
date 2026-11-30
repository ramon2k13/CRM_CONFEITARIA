import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DollarSign, Repeat, ShoppingBag, TrendingUp } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/lib/api";
import { brl, EVENT_TYPES, monthLabel } from "@/lib/format";
import { Avatar, KpiCard, PageHeader, Section } from "@/components/common";

const COLORS = ["#E91E63", "#F48FB1", "#F59E0B", "#22C55E", "#A855F7", "#FFB6C1", "#0EA5E9", "#C2185B", "#94A3B8"];
const tip = { borderRadius: 12, border: "1px solid hsl(var(--border))", background: "hsl(var(--card))" };
const axis = { fontSize: 11, fill: "hsl(var(--muted-foreground))" };

export default function Analytics() {
  const { data } = useApi("/analytics");
  if (!data) return <Skeleton className="h-96 rounded-2xl" />;
  const types = data.revenue_by_event_type.map((t) => ({ ...t, name: EVENT_TYPES[t.type] || t.type }));
  const maxProd = Math.max(1, ...data.popular_products.map((p) => p.count));

  return (
    <div data-testid="analytics-page">
      <PageHeader eyebrow="Inteligência de vendas" title="Análises" subtitle="Entenda quem volta, o que vende e onde está a receita." />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard icon={Repeat} label="Taxa de recompra" value={`${data.repeat_customer_rate}%`} hint="Clientes com 2+ pedidos" highlight testId="analytics-repeat-rate" />
        <KpiCard icon={TrendingUp} label="Retenção anual" value={`${data.retention_rate}%`} hint="Voltaram nos últimos 12 meses" testId="analytics-retention-rate" />
        <KpiCard icon={DollarSign} label="Ticket médio" value={brl(data.average_ticket)} testId="analytics-average-ticket" />
        <KpiCard icon={ShoppingBag} label="Receita total" value={brl(data.total_revenue)} hint={`${data.total_orders} pedidos`} testId="analytics-total-revenue" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
        <Section title="Receita por mês" testId="analytics-revenue-by-month">
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={data.revenue_by_month} margin={{ left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="month" tickFormatter={monthLabel} tick={axis} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k` : v)} tick={axis} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v) => brl(v)} labelFormatter={monthLabel} contentStyle={tip} cursor={{ fill: "hsl(var(--muted))" }} />
                <Bar dataKey="revenue" name="Receita" fill="#E91E63" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Section>
        <Section title="Receita por tipo de evento" testId="analytics-revenue-by-type">
          <div className="h-52">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={types} dataKey="revenue" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={3}>
                  {types.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v) => brl(v)} contentStyle={tip} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-2 space-y-1.5">
            {types.map((t, i) => <li key={t.type} className="flex items-center justify-between text-xs"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{t.name}</span><span className="num font-semibold">{brl(t.revenue)}</span></li>)}
          </ul>
        </Section>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Section title="Melhores clientes" testId="analytics-top-customers">
          <ol className="space-y-3">
            {data.top_customers.map((c, i) => (
              <li key={c.customer_id} className="flex items-center gap-3">
                <span className="num w-5 text-sm font-bold text-muted-foreground">{i + 1}</span>
                <Avatar name={c.name} size="h-9 w-9" />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{c.name}</p><p className="text-xs text-muted-foreground">{c.orders} pedidos</p></div>
                <span className="num text-sm font-bold">{brl(c.revenue)}</span>
              </li>
            ))}
          </ol>
        </Section>
        <Section title="Produtos mais vendidos" testId="analytics-popular-products">
          <ul className="space-y-4">
            {data.popular_products.map((p) => (
              <li key={p.product}>
                <div className="mb-1 flex justify-between text-sm"><span>{p.product}</span><span className="num font-semibold">{p.count}</span></div>
                <div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-gradient-to-r from-primary to-blossom" style={{ width: `${(p.count / maxProd) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  );
}
