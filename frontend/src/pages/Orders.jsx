import { useState } from "react";
import { toast } from "sonner";
import { Cake, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/context/AuthContext";
import { useQuickAdd } from "@/context/QuickAdd";
import { api, errMsg, fileUrl, useApi, useRefresh } from "@/lib/api";
import { brl, CATEGORIES, fmtDate } from "@/lib/format";
import { EmptyState, PageHeader } from "@/components/common";

const OrderCard = ({ o, onOpen, onDelete }) => (
  <div className="card-soft group overflow-hidden" data-testid={`order-card-${o.id}`}>
    <button onClick={onOpen} className="block w-full text-left" data-testid={`order-open-${o.id}`}>
      <div className="relative">
        {o.files[0] ? <img src={fileUrl(o.files[0].file_url)} alt="" className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-105" /> : <div className="grid aspect-[4/3] place-items-center bg-secondary text-primary"><Cake className="h-10 w-10" /></div>}
        <span className="absolute left-3 top-3 rounded-full bg-card/90 px-2.5 py-1 text-[11px] font-semibold backdrop-blur">{o.product_category}</span>
        {o.files.length > 1 && <span className="absolute right-3 top-3 rounded-full bg-foreground/70 px-2 py-0.5 text-[11px] text-background">+{o.files.length - 1}</span>}
      </div>
      <div className="p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate font-display font-semibold">{o.customer_name}</p>
          <p className="num font-bold text-primary">{brl(o.total_value)}</p>
        </div>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{o.theme || o.description || "—"}</p>
        <p className="mt-2 text-xs text-muted-foreground">Pedido {fmtDate(o.order_date)}{o.delivery_date ? ` · Entrega ${fmtDate(o.delivery_date)}` : ""}</p>
        {o.event_name && <p className="mt-1 truncate text-xs font-medium text-secondary-foreground">{o.event_name}</p>}
      </div>
    </button>
    {onDelete && <div className="border-t px-4 py-2 text-right"><button onClick={onDelete} className="inline-flex items-center gap-1 text-xs text-destructive" data-testid={`order-delete-${o.id}`}><Trash2 className="h-3.5 w-3.5" />Excluir</button></div>}
  </div>
);

export default function Orders() {
  const [q, setQ] = useState("");
  const [month, setMonth] = useState("");
  const [cat, setCat] = useState("all");
  const { isOwner } = useAuth();
  const open = useQuickAdd();
  const refresh = useRefresh();
  const { data = [], isLoading } = useApi("/orders", { q: q || undefined, month: month || undefined, category: cat === "all" ? undefined : cat });
  const total = data.reduce((s, o) => s + o.total_value, 0);

  const remove = async (o) => {
    if (!window.confirm("Excluir este pedido?")) return;
    try { await api.delete(`/orders/${o.id}`); toast.success("Pedido excluído"); refresh(); } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div data-testid="orders-page">
      <PageHeader eyebrow="Vendas" title="Pedidos" subtitle={`${data.length} pedido(s) · ${brl(total)}`}
        actions={<Button className="rounded-full" onClick={() => open("order")} data-testid="new-order-button"><Plus className="mr-2 h-4 w-4" />Novo pedido</Button>} />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por cliente, tema ou descrição" className="h-11 rounded-full bg-card pl-10" data-testid="order-search-input" />
        </div>
        <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="h-11 rounded-full bg-card sm:w-48" data-testid="order-month-filter" />
        <Select value={cat} onValueChange={setCat}>
          <SelectTrigger className="h-11 rounded-full bg-card sm:w-56" data-testid="order-category-filter"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as categorias</SelectItem>
            {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {isLoading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}</div>
        : data.length === 0 ? <EmptyState icon={Cake} title="Nenhum pedido encontrado" text="Registre a primeira venda com a foto do bolo." testId="orders-empty" />
        : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{data.map((o) => <OrderCard key={o.id} o={o} onOpen={() => open("order", { order: o })} onDelete={isOwner ? () => remove(o) : null} />)}</div>}
    </div>
  );
}
