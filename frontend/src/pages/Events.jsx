import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { CalendarHeart, Pencil, Plus, Repeat, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/context/AuthContext";
import { useQuickAdd } from "@/context/QuickAdd";
import { api, errMsg, useApi, useRefresh } from "@/lib/api";
import { EVENT_TYPES, fmtDate } from "@/lib/format";
import { DaysPill, EmptyState, PageHeader } from "@/components/common";
import { WhatsAppButton } from "@/components/WhatsAppButton";

export default function Events() {
  const [type, setType] = useState("all");
  const { isOwner } = useAuth();
  const open = useQuickAdd();
  const refresh = useRefresh();
  const { data = [], isLoading } = useApi("/events");
  const list = data.filter((e) => type === "all" || e.event_type === type);

  const remove = async (e) => {
    if (!window.confirm(`Excluir "${e.event_name}" e seus lembretes?`)) return;
    try { await api.delete(`/events/${e.id}`); toast.success("Evento excluído"); refresh(); } catch (err) { toast.error(errMsg(err)); }
  };

  return (
    <div data-testid="events-page">
      <PageHeader eyebrow="Datas especiais" title="Eventos" subtitle="Cada evento recorrente gera lembretes automáticos todo ano."
        actions={<Button className="rounded-full" onClick={() => open("event")} data-testid="new-event-button"><Plus className="mr-2 h-4 w-4" />Novo evento</Button>} />
      <div className="mb-5">
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="h-11 rounded-full bg-card sm:w-64" data-testid="event-type-filter"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os tipos</SelectItem>
            {Object.entries(EVENT_TYPES).filter(([k]) => k !== "sem_evento").map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {isLoading ? <Skeleton className="h-64 rounded-2xl" /> : list.length === 0 ? (
        <EmptyState icon={CalendarHeart} title="Nenhum evento" text="Cadastre aniversários, casamentos e chás de bebê das suas clientes." testId="events-empty" />
      ) : (
        <div className="card-soft divide-y overflow-hidden">
          {list.map((e) => (
            <div key={e.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center" data-testid={`event-row-${e.id}`}>
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-secondary text-center font-display leading-none text-primary">
                  <span><span className="block text-lg font-bold">{e.next_date ? e.next_date.slice(8, 10) : "—"}</span><span className="text-[10px] uppercase">{e.next_date ? new Date(`${e.next_date}T12:00:00`).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "") : ""}</span></span>
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{e.event_name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    <Link to={`/customers/${e.customer_id}`} className="hover:text-primary">{e.customer_name}</Link> · {EVENT_TYPES[e.event_type]} · {fmtDate(e.next_date || e.event_date)}
                    {e.recurring && <Repeat className="ml-1 inline h-3 w-3" />}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {e.days_remaining !== null ? <DaysPill days={e.days_remaining} /> : <span className="text-xs text-muted-foreground">Encerrado</span>}
                <WhatsAppButton compact number={e.customer_whatsapp} customerName={e.customer_name} eventName={e.event_name} testId={`event-whatsapp-${e.id}`} />
                <Button size="icon" variant="ghost" className="rounded-full" onClick={() => open("event", { event: e })} data-testid={`event-edit-${e.id}`}><Pencil className="h-4 w-4" /></Button>
                {isOwner && <Button size="icon" variant="ghost" className="rounded-full text-destructive" onClick={() => remove(e)} data-testid={`event-delete-${e.id}`}><Trash2 className="h-4 w-4" /></Button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
