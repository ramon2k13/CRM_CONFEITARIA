import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ImagePlus, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, errMsg, fileUrl, useApi, useRefresh } from "@/lib/api";
import { CATEGORIES, todayISO } from "@/lib/format";

const parseMoney = (v) => {
  const s = String(v).trim();
  const n = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : /^\d+\.\d{1,2}$/.test(s) ? s : s.replace(/\./g, "");
  return parseFloat(n);
};

const EMPTY = { customer_id: "", event_id: "none", order_date: "", delivery_date: "", total_value: "", product_category: "Bolo de Aniversário", theme: "", description: "", notes: "" };

const PhotoPicker = ({ label, kind, files, setFiles, existing, testId }) => {
  const ref = useRef();
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <div className="mt-1 flex flex-wrap gap-2">
        {existing.map((f) => <img key={f.id} src={fileUrl(f.file_url)} alt="" className="h-16 w-16 rounded-xl object-cover" />)}
        {files.map((f, i) => (
          <div key={i} className="relative">
            <img src={URL.createObjectURL(f)} alt="" className="h-16 w-16 rounded-xl object-cover" />
            <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-foreground text-background"><X className="h-3 w-3" /></button>
          </div>
        ))}
        <button type="button" onClick={() => ref.current.click()} data-testid={testId} className="grid h-16 w-16 place-items-center rounded-xl border-2 border-dashed text-muted-foreground hover:border-primary hover:text-primary">
          <ImagePlus className="h-5 w-5" />
        </button>
        <input ref={ref} type="file" accept="image/*" multiple hidden data-testid={`${testId}-input`} onChange={(e) => { setFiles([...files, ...Array.from(e.target.files)]); e.target.value = ""; }} />
      </div>
    </div>
  );
};

export const OrderDialog = ({ open, onOpenChange, order, customerId, eventId }) => {
  const [form, setForm] = useState(EMPTY);
  const [cake, setCake] = useState([]);
  const [insp, setInsp] = useState([]);
  const [saving, setSaving] = useState(false);
  const { data: customers = [] } = useApi(open ? "/customers" : null);
  const { data: events = [] } = useApi(open ? "/events" : null);
  const refresh = useRefresh();

  useEffect(() => {
    if (!open) return;
    setCake([]); setInsp([]);
    setForm(order ? { ...EMPTY, ...order, event_id: order.event_id || "none", delivery_date: order.delivery_date || "", total_value: String(order.total_value).replace(".", ",") }
      : { ...EMPTY, customer_id: customerId || "", event_id: eventId || "none", order_date: todayISO() });
  }, [open, order, customerId, eventId]);

  const custEvents = useMemo(() => events.filter((e) => e.customer_id === form.customer_id), [events, form.customer_id]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const upload = async (oid, files, kind) => {
    for (const f of files) {
      const fd = new FormData();
      fd.append("file", f);
      fd.append("kind", kind);
      await api.post(`/orders/${oid}/files`, fd);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.customer_id) return toast.error("Selecione a cliente");
    setSaving(true);
    try {
      const payload = { customer_id: form.customer_id, event_id: form.event_id === "none" ? null : form.event_id, order_date: form.order_date,
        delivery_date: form.delivery_date || null, total_value: parseMoney(form.total_value) || 0,
        product_category: form.product_category, theme: form.theme, description: form.description, notes: form.notes };
      const { data } = order ? await api.put(`/orders/${order.id}`, payload) : await api.post("/orders", payload);
      await upload(data.id, cake, "cake");
      await upload(data.id, insp, "inspiration");
      toast.success("Pedido salvo com sucesso");
      refresh();
      onOpenChange(false);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const existing = order?.files || [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-2xl" data-testid="order-dialog">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{order ? "Editar pedido" : "Novo pedido"}</DialogTitle>
          <DialogDescription>Registre a venda e as fotos do bolo para lembrar no próximo ano.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-xs">Cliente *</Label>
            <Select value={form.customer_id} onValueChange={(v) => setForm((f) => ({ ...f, customer_id: v, event_id: "none" }))}>
              <SelectTrigger className="mt-1 h-11 rounded-xl" data-testid="order-form-customer-select"><SelectValue placeholder="Selecione a cliente" /></SelectTrigger>
              <SelectContent>{customers.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Evento</Label>
            <Select value={form.event_id} onValueChange={(v) => setForm((f) => ({ ...f, event_id: v }))}>
              <SelectTrigger className="mt-1 h-11 rounded-xl" data-testid="order-form-event-select"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sem evento vinculado</SelectItem>
                {custEvents.map((e) => <SelectItem key={e.id} value={e.id}>{e.event_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Data do pedido *</Label>
            <Input type="date" required value={form.order_date} onChange={set("order_date")} className="mt-1 h-11 rounded-xl" data-testid="order-form-order-date-input" />
          </div>
          <div>
            <Label className="text-xs">Data de entrega</Label>
            <Input type="date" value={form.delivery_date} onChange={set("delivery_date")} className="mt-1 h-11 rounded-xl" data-testid="order-form-delivery-date-input" />
          </div>
          <div>
            <Label className="text-xs">Valor total (R$) *</Label>
            <Input inputMode="decimal" required value={form.total_value} onChange={set("total_value")} placeholder="350,00" className="num mt-1 h-11 rounded-xl" data-testid="order-form-value-input" />
          </div>
          <div>
            <Label className="text-xs">Categoria</Label>
            <Select value={form.product_category} onValueChange={(v) => setForm((f) => ({ ...f, product_category: v }))}>
              <SelectTrigger className="mt-1 h-11 rounded-xl" data-testid="order-form-category-select"><SelectValue /></SelectTrigger>
              <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label className="text-xs">Tema</Label>
            <Input value={form.theme} onChange={set("theme")} placeholder="Ex: Patrulha Canina, Floral rosé" className="mt-1 h-11 rounded-xl" data-testid="order-form-theme-input" />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-xs">Descrição</Label>
            <Textarea value={form.description} onChange={set("description")} placeholder="Sabor, recheio, tamanho, quantidade de doces..." className="mt-1 rounded-xl" data-testid="order-form-description-input" />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-xs">Observações</Label>
            <Input value={form.notes} onChange={set("notes")} className="mt-1 h-11 rounded-xl" data-testid="order-form-notes-input" />
          </div>
          <PhotoPicker label="Foto do bolo" kind="cake" files={cake} setFiles={setCake} existing={existing.filter((f) => f.kind === "cake")} testId="order-form-cake-photo" />
          <PhotoPicker label="Imagens de inspiração" kind="inspiration" files={insp} setFiles={setInsp} existing={existing.filter((f) => f.kind === "inspiration")} testId="order-form-inspiration-photo" />
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} data-testid="order-form-cancel-button">Cancelar</Button>
            <Button type="submit" disabled={saving} className="rounded-full px-6" data-testid="order-form-submit-button">{saving ? "Salvando..." : "Salvar pedido"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
