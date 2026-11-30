import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, errMsg, useApi, useRefresh } from "@/lib/api";
import { EVENT_TYPES } from "@/lib/format";

const OFFSETS = [60, 30, 15, 7];
const EMPTY = { customer_id: "", event_name: "", event_type: "aniversario_infantil", event_date: "", recurring: true, reminder_schedule: OFFSETS };

export const EventDialog = ({ open, onOpenChange, event, customerId }) => {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const { data: customers = [] } = useApi(open ? "/customers" : null);
  const refresh = useRefresh();

  useEffect(() => {
    if (open) setForm(event ? { ...EMPTY, ...event } : { ...EMPTY, customer_id: customerId || "" });
  }, [open, event, customerId]);

  const toggleOffset = (o) =>
    setForm((f) => ({ ...f, reminder_schedule: f.reminder_schedule.includes(o) ? f.reminder_schedule.filter((x) => x !== o) : [...f.reminder_schedule, o] }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.customer_id) return toast.error("Selecione a cliente");
    setSaving(true);
    try {
      const payload = { customer_id: form.customer_id, event_name: form.event_name, event_type: form.event_type, event_date: form.event_date, recurring: form.recurring, reminder_schedule: form.reminder_schedule };
      event ? await api.put(`/events/${event.id}`, payload) : await api.post("/events", payload);
      toast.success("Evento salvo — lembretes gerados automaticamente");
      refresh();
      onOpenChange(false);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-lg" data-testid="event-dialog">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{event ? "Editar evento" : "Novo evento"}</DialogTitle>
          <DialogDescription>Datas especiais que se repetem todo ano viram oportunidades de venda.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div>
            <Label className="text-xs">Cliente *</Label>
            <Select value={form.customer_id} onValueChange={(v) => setForm((f) => ({ ...f, customer_id: v }))}>
              <SelectTrigger className="mt-1 h-11 rounded-xl" data-testid="event-form-customer-select"><SelectValue placeholder="Selecione a cliente" /></SelectTrigger>
              <SelectContent>
                {customers.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="e-name" className="text-xs">Nome do evento *</Label>
            <Input id="e-name" required data-testid="event-form-name-input" value={form.event_name} onChange={(e) => setForm((f) => ({ ...f, event_name: e.target.value }))} placeholder="Ex: Aniversário do Pedro" className="mt-1 h-11 rounded-xl" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label className="text-xs">Tipo</Label>
              <Select value={form.event_type} onValueChange={(v) => setForm((f) => ({ ...f, event_type: v }))}>
                <SelectTrigger className="mt-1 h-11 rounded-xl" data-testid="event-form-type-select"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(EVENT_TYPES).filter(([k]) => k !== "sem_evento").map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="e-date" className="text-xs">Data do evento *</Label>
              <Input id="e-date" type="date" required data-testid="event-form-date-input" value={form.event_date} onChange={(e) => setForm((f) => ({ ...f, event_date: e.target.value }))} className="mt-1 h-11 rounded-xl" />
            </div>
          </div>
          <label className="flex items-center justify-between rounded-xl border bg-secondary/40 p-3">
            <div>
              <p className="text-sm font-semibold">Repete todo ano</p>
              <p className="text-xs text-muted-foreground">Eventos recorrentes nunca expiram</p>
            </div>
            <Switch checked={form.recurring} onCheckedChange={(v) => setForm((f) => ({ ...f, recurring: v }))} data-testid="event-form-recurring-switch" />
          </label>
          <div>
            <Label className="text-xs">Lembrar antes do evento</Label>
            <div className="mt-2 flex flex-wrap gap-2">
              {OFFSETS.map((o) => {
                const on = form.reminder_schedule.includes(o);
                return (
                  <button type="button" key={o} onClick={() => toggleOffset(o)} data-testid={`event-form-offset-${o}`}
                    className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors ${on ? "border-primary bg-primary text-white" : "bg-card text-muted-foreground hover:border-primary/50"}`}>
                    {o} dias
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} data-testid="event-form-cancel-button">Cancelar</Button>
            <Button type="submit" disabled={saving} className="rounded-full px-6" data-testid="event-form-submit-button">{saving ? "Salvando..." : "Salvar evento"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
