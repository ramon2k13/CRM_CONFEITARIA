import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, UserPlus, Users, Instagram } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuickAdd } from "@/context/QuickAdd";
import { useApi } from "@/lib/api";
import { brl, fmtDate } from "@/lib/format";
import { Avatar, DaysPill, EmptyState, PageHeader } from "@/components/common";
import { WhatsAppButton } from "@/components/WhatsAppButton";

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

const CustomerCard = ({ c }) => {
  const nav = useNavigate();
  return (
    <div onClick={() => nav(`/customers/${c.id}`)} data-testid={`customer-card-${c.id}`} className="card-soft cursor-pointer p-4 transition-transform hover:-translate-y-0.5">
      <div className="flex items-start gap-3">
        <Avatar name={c.name} size="h-11 w-11" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display font-semibold">{c.name}</p>
          <p className="num truncate text-xs text-muted-foreground">{c.whatsapp || c.phone || "Sem telefone"}</p>
          {c.instagram && <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground"><Instagram className="h-3 w-3" />{c.instagram}</p>}
        </div>
        <WhatsAppButton compact number={c.whatsapp || c.phone} customerName={c.name} eventName={c.next_event?.event_name} testId={`customer-whatsapp-${c.id}`} />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-muted/50 p-2.5 text-center">
        <div><p className="num text-sm font-bold">{c.total_orders}</p><p className="text-[10px] text-muted-foreground">pedidos</p></div>
        <div><p className="num text-sm font-bold">{brl(c.total_revenue)}</p><p className="text-[10px] text-muted-foreground">gerado</p></div>
        <div><p className="num text-sm font-bold">{c.last_purchase ? fmtDate(c.last_purchase) : "—"}</p><p className="text-[10px] text-muted-foreground">última compra</p></div>
      </div>
      {c.next_event && (
        <div className="mt-3 flex items-center justify-between gap-2 text-xs">
          <span className="truncate text-muted-foreground">{c.next_event.event_name}</span>
          <DaysPill days={c.next_event.days_remaining} />
        </div>
      )}
    </div>
  );
};

export default function Customers() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("active");
  const [month, setMonth] = useState("all");
  const open = useQuickAdd();
  const { data = [], isLoading } = useApi("/customers", { q: q || undefined, status, month: month === "all" ? undefined : month });

  return (
    <div data-testid="customers-page">
      <PageHeader eyebrow="Relacionamento" title="Clientes" subtitle={`${data.length} cliente(s)`}
        actions={<Button className="rounded-full" onClick={() => open("customer")} data-testid="new-customer-button"><UserPlus className="mr-2 h-4 w-4" />Nova cliente</Button>} />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, telefone, e-mail ou Instagram" className="h-11 rounded-full bg-card pl-10" data-testid="customer-search-input" />
        </div>
        <Select value={month} onValueChange={setMonth}>
          <SelectTrigger className="h-11 rounded-full bg-card sm:w-56" data-testid="customer-month-filter"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os meses de evento</SelectItem>
            {MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>Eventos em {m}</SelectItem>)}
          </SelectContent>
        </Select>
        <Tabs value={status} onValueChange={setStatus}>
          <TabsList className="h-11 rounded-full">
            <TabsTrigger value="active" className="rounded-full" data-testid="customer-status-active-tab">Ativas</TabsTrigger>
            <TabsTrigger value="archived" className="rounded-full" data-testid="customer-status-archived-tab">Arquivadas</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-48 rounded-2xl" />)}</div>
      ) : data.length === 0 ? (
        <EmptyState icon={Users} title="Nenhuma cliente encontrada" text="Ajuste a busca ou cadastre uma nova cliente." testId="customers-empty" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data.map((c) => <CustomerCard key={c.id} c={c} />)}</div>
      )}
    </div>
  );
}
