import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { AlarmClock, BellRing, Check, NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { api, errMsg, useApi, useRefresh } from "@/lib/api";
import { EVENT_TYPES, fmtDate } from "@/lib/format";
import { Avatar, DaysPill, EmptyState, PageHeader } from "@/components/common";
import { WhatsAppButton } from "@/components/WhatsAppButton";

const TABS = [["today", "Hoje"], ["upcoming", "Próximos"], ["missed", "Atrasados"], ["snoozed", "Adiados"], ["completed", "Concluídos"]];

const NotesDialog = ({ reminder, onClose }) => {
  const [text, setText] = useState("");
  const refresh = useRefresh();
  const save = async () => {
    try { await api.post(`/reminders/${reminder.id}/notes`, { text }); toast.success("Nota adicionada"); setText(""); refresh(); onClose(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Dialog open={!!reminder} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="rounded-2xl" data-testid="reminder-notes-dialog">
        <DialogHeader><DialogTitle className="font-display">Notas · {reminder?.customer_name}</DialogTitle></DialogHeader>
        <div className="max-h-48 space-y-2 overflow-y-auto">
          {(reminder?.notes || []).length === 0 && <p className="text-sm text-muted-foreground">Nenhuma nota ainda.</p>}
          {(reminder?.notes || []).map((n, i) => <div key={i} className="rounded-xl bg-muted p-3 text-sm"><p>{n.text}</p><p className="mt-1 text-xs text-muted-foreground">{n.author} · {fmtDate(n.created_at)}</p></div>)}
        </div>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Ex: Cliente pediu orçamento do bolo de 2 andares" className="rounded-xl" data-testid="reminder-note-input" />
        <Button onClick={save} disabled={!text.trim()} className="rounded-full" data-testid="reminder-note-save-button">Salvar nota</Button>
      </DialogContent>
    </Dialog>
  );
};

const ReminderCard = ({ r, bucket, onNotes }) => {
  const refresh = useRefresh();
  const act = async (fn, msg) => { try { await fn(); toast.success(msg); refresh(); } catch (e) { toast.error(errMsg(e)); } };
  const open = bucket !== "completed";
  return (
    <div className="card-soft p-4 fade-up" data-testid={`reminder-card-${r.id}`}>
      <div className="flex items-start gap-3">
        <Avatar name={r.customer_name} size="h-11 w-11" />
        <div className="min-w-0 flex-1">
          <Link to={`/customers/${r.customer_id}`} className="block truncate font-display font-semibold hover:text-primary">{r.customer_name}</Link>
          <p className="truncate text-sm">{r.event_name}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{EVENT_TYPES[r.event_type]} · evento em {fmtDate(r.occurrence_date)}</p>
        </div>
        <DaysPill days={r.days_remaining} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="rounded-full bg-secondary px-2.5 py-1 font-semibold text-secondary-foreground">Lembrete {r.offset_days} dias</span>
        <span>{r.status === "snoozed" ? `Adiado até ${fmtDate(r.snoozed_until)}` : r.status === "completed" ? `Concluído ${fmtDate(r.completed_at)}` : `Agendado ${fmtDate(r.reminder_date)}`}</span>
        {r.last_contacted_at && <span className="text-success">· WhatsApp aberto</span>}
        {r.notes?.length > 0 && <span>· {r.notes.length} nota(s)</span>}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <WhatsAppButton number={r.customer_whatsapp} customerName={r.customer_name} eventName={r.event_name} reminderId={r.id} testId={`reminder-whatsapp-${r.id}`} />
        {open && <Button size="sm" className="h-9 rounded-full" onClick={() => act(() => api.post(`/reminders/${r.id}/complete`), "Lembrete concluído")} data-testid={`reminder-complete-${r.id}`}><Check className="mr-1 h-4 w-4" />Concluir</Button>}
        {open && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button size="sm" variant="outline" className="h-9 rounded-full" data-testid={`reminder-snooze-${r.id}`}><AlarmClock className="mr-1 h-4 w-4" />Adiar</Button></DropdownMenuTrigger>
            <DropdownMenuContent className="rounded-xl">
              {[1, 3, 7].map((d) => <DropdownMenuItem key={d} onClick={() => act(() => api.post(`/reminders/${r.id}/snooze`, { days: d }), `Adiado por ${d} dia(s)`)} data-testid={`reminder-snooze-${d}-${r.id}`}>Adiar {d} dia(s)</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Button size="sm" variant="ghost" className="h-9 rounded-full" onClick={() => onNotes(r)} data-testid={`reminder-notes-${r.id}`}><NotebookPen className="mr-1 h-4 w-4" />Nota</Button>
      </div>
    </div>
  );
};

export default function Reminders() {
  const [bucket, setBucket] = useState("today");
  const [notesFor, setNotesFor] = useState(null);
  const { data: counts } = useApi("/reminders/counts");
  const { data = [], isLoading } = useApi("/reminders", { bucket });

  return (
    <div data-testid="reminders-page">
      <PageHeader eyebrow="Motor de lembretes" title="Central de lembretes" subtitle="Lembretes gerados automaticamente 60, 30, 15 e 7 dias antes de cada evento." />
      <Tabs value={bucket} onValueChange={setBucket} className="mb-5">
        <TabsList className="h-auto flex-wrap justify-start gap-1 rounded-2xl bg-card p-1.5">
          {TABS.map(([k, l]) => (
            <TabsTrigger key={k} value={k} className="rounded-xl px-4 py-2 data-[state=active]:bg-primary data-[state=active]:text-white" data-testid={`tab-${k}-reminders`}>
              {l}{counts && counts[k] !== undefined && <span className="num ml-2 rounded-full bg-muted px-1.5 text-[11px] text-foreground">{counts[k]}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {isLoading ? <div className="grid gap-4 md:grid-cols-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}</div>
        : data.length === 0 ? <EmptyState icon={BellRing} title="Tudo em dia!" text="Nenhum lembrete nesta lista." testId="reminders-empty" />
        : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.map((r) => <ReminderCard key={r.id} r={r} bucket={bucket} onNotes={setNotesFor} />)}</div>}
      <NotesDialog reminder={notesFor} onClose={() => setNotesFor(null)} />
    </div>
  );
}
