import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Archive, ArchiveRestore, ArrowLeft, CalendarHeart, Cake, Mail, MapPin, Pencil, Phone, Plus, Instagram, MessageSquare, UserPlus, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useQuickAdd } from "@/context/QuickAdd";
import { api, errMsg, fileUrl, useApi, useRefresh } from "@/lib/api";
import { brl, EVENT_TYPES, fmtDate } from "@/lib/format";
import { Avatar, DaysPill, KpiCard, Section } from "@/components/common";
import { WhatsAppButton } from "@/components/WhatsAppButton";

const TL_ICON = { order: Cake, event: CalendarHeart, contact: MessageSquare, created: UserPlus };

const Profile = ({ c, nextEvent, onEdit, onArchive, isOwner }) => (
  <div className="card-soft overflow-hidden fade-up">
    <div className="h-20 bg-gradient-to-r from-primary via-[#F06292] to-blossom" />
    <div className="-mt-10 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="rounded-full border-4 border-card"><Avatar name={c.name} size="h-20 w-20 text-2xl" /></div>
        <div className="flex flex-wrap gap-2">
          <WhatsAppButton number={c.whatsapp || c.phone} customerName={c.name} eventName={nextEvent?.event_name} testId="customer-detail-whatsapp-button" />
          <Button variant="outline" className="h-9 rounded-full" onClick={onEdit} data-testid="customer-edit-button"><Pencil className="mr-1.5 h-4 w-4" />Editar</Button>
          {isOwner && <Button variant="outline" className="h-9 rounded-full" onClick={onArchive} data-testid="customer-archive-button">{c.archived ? <><ArchiveRestore className="mr-1.5 h-4 w-4" />Restaurar</> : <><Archive className="mr-1.5 h-4 w-4" />Arquivar</>}</Button>}
        </div>
      </div>
      <h1 className="mt-3 font-display text-2xl font-bold sm:text-3xl" data-testid="customer-detail-name">{c.name}</h1>
      {c.archived && <span className="mt-1 inline-block rounded-full bg-muted px-2 py-0.5 text-xs">Arquivada</span>}
      <div className="mt-3 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
        {c.phone && <p className="flex items-center gap-2"><Phone className="h-4 w-4" /><span className="num">{c.phone}</span></p>}
        {c.email && <p className="flex items-center gap-2"><Mail className="h-4 w-4" />{c.email}</p>}
        {c.instagram && <p className="flex items-center gap-2"><Instagram className="h-4 w-4" />{c.instagram}</p>}
        {c.address && <p className="flex items-center gap-2"><MapPin className="h-4 w-4" />{c.address}</p>}
      </div>
      {c.notes && <p className="mt-3 rounded-xl bg-secondary/60 p-3 text-sm text-secondary-foreground">{c.notes}</p>}
      <p className="mt-3 text-xs text-muted-foreground">Cliente desde {fmtDate(c.created_at)}</p>
    </div>
  </div>
);

export default function CustomerDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { isOwner } = useAuth();
  const open = useQuickAdd();
  const refresh = useRefresh();
  const { data, isLoading } = useApi(`/customers/${id}`);
  if (isLoading || !data) return <Skeleton className="h-96 rounded-2xl" />;
  const { customer: c, stats, events, orders, timeline } = data;
  const nextEvent = events.find((e) => e.days_remaining !== null);

  const archive = async () => {
    try {
      await api.post(`/customers/${id}/archive`, null, { params: { archived: !c.archived } });
      toast.success(c.archived ? "Cliente restaurada" : "Cliente arquivada");
      refresh();
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div data-testid="customer-detail-page">
      <button onClick={() => nav(-1)} className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground" data-testid="back-button"><ArrowLeft className="h-4 w-4" />Voltar</button>
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Profile c={c} nextEvent={nextEvent} isOwner={isOwner} onEdit={() => open("customer", { customer: c })} onArchive={archive} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard icon={Cake} label="Total de pedidos" value={stats.total_orders} testId="customer-stat-orders" />
            <KpiCard icon={Repeat} label="Receita gerada" value={brl(stats.total_revenue)} testId="customer-stat-revenue" />
            <KpiCard icon={CalendarHeart} label="Última compra" value={stats.last_purchase ? fmtDate(stats.last_purchase) : "—"} testId="customer-stat-last-purchase" />
            <KpiCard icon={CalendarHeart} label="Próximos eventos" value={stats.upcoming_events} highlight testId="customer-stat-upcoming" />
          </div>
          <Section title="Eventos" testId="customer-events-section" action={<Button size="sm" variant="outline" className="rounded-full" onClick={() => open("event", { customerId: id })} data-testid="customer-add-event-button"><Plus className="mr-1 h-4 w-4" />Evento</Button>}>
            {events.length === 0 && <p className="text-sm text-muted-foreground">Cadastre o aniversário ou data especial desta cliente.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              {events.map((e) => (
                <button key={e.id} onClick={() => open("event", { event: e })} className="rounded-xl border bg-muted/30 p-3 text-left transition-colors hover:border-primary/40" data-testid={`customer-event-${e.id}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold">{e.event_name}</p>
                    {e.days_remaining !== null && <DaysPill days={e.days_remaining} />}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{EVENT_TYPES[e.event_type]} · {e.recurring ? "Todo ano" : "Única vez"} · {fmtDate(e.next_date || e.event_date)}</p>
                </button>
              ))}
            </div>
          </Section>
          <Section title="Pedidos" testId="customer-orders-section" action={<Button size="sm" className="rounded-full" onClick={() => open("order", { customerId: id })} data-testid="customer-add-order-button"><Plus className="mr-1 h-4 w-4" />Pedido</Button>}>
            {orders.length === 0 && <p className="text-sm text-muted-foreground">Nenhum pedido ainda.</p>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {orders.map((o) => (
                <button key={o.id} onClick={() => open("order", { order: o })} className="overflow-hidden rounded-xl border text-left transition-transform hover:-translate-y-0.5" data-testid={`customer-order-${o.id}`}>
                  {o.files[0] ? <img src={fileUrl(o.files[0].file_url)} alt="" className="aspect-square w-full object-cover" /> : <div className="grid aspect-square place-items-center bg-secondary text-primary"><Cake className="h-8 w-8" /></div>}
                  <div className="p-2.5">
                    <p className="num text-sm font-bold">{brl(o.total_value)}</p>
                    <p className="truncate text-xs text-muted-foreground">{o.theme || o.product_category} · {fmtDate(o.order_date)}</p>
                  </div>
                </button>
              ))}
            </div>
          </Section>
        </div>
        <Section title="Histórico" testId="customer-timeline" className="h-fit">
          <ol className="relative ml-3 border-l-2 border-secondary">
            {timeline.map((t, i) => {
              const Icon = TL_ICON[t.type];
              return (
                <li key={i} className="mb-5 ml-5">
                  <span className="absolute -left-[13px] grid h-6 w-6 place-items-center rounded-full bg-card ring-2 ring-secondary"><Icon className="h-3.5 w-3.5 text-primary" /></span>
                  <p className="text-sm font-semibold">{t.title}</p>
                  <p className="text-xs text-muted-foreground">{fmtDate(t.date)}{t.subtitle ? ` · ${t.subtitle}` : ""}{t.value ? ` · ${brl(t.value)}` : ""}</p>
                </li>
              );
            })}
          </ol>
          <Link to="/reminders" className="text-sm font-semibold text-primary">Ver lembretes →</Link>
        </Section>
      </div>
    </div>
  );
}
