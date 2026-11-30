import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, errMsg, useRefresh } from "@/lib/api";

const EMPTY = { name: "", phone: "", whatsapp: "", instagram: "", email: "", address: "", notes: "" };
const FIELDS = [
  ["name", "Nome completo *", "Ex: Ana Paula Ribeiro"],
  ["phone", "Telefone", "(11) 98765-4321"],
  ["whatsapp", "WhatsApp", "Se vazio, usamos o telefone"],
  ["instagram", "Instagram", "@perfil"],
  ["email", "E-mail", "cliente@email.com"],
  ["address", "Endereço", "Rua, número, bairro"],
];

export const CustomerDialog = ({ open, onOpenChange, customer, onSaved }) => {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const refresh = useRefresh();

  useEffect(() => {
    if (open) setForm(customer ? { ...EMPTY, ...customer } : EMPTY);
  }, [open, customer]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = Object.fromEntries(Object.keys(EMPTY).map((k) => [k, form[k] || ""]));
      const { data } = customer ? await api.put(`/customers/${customer.id}`, payload) : await api.post("/customers", payload);
      toast.success(customer ? "Cliente atualizada" : "Cliente cadastrada com sucesso");
      refresh();
      onSaved?.(data);
      onOpenChange(false);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-lg" data-testid="customer-dialog">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{customer ? "Editar cliente" : "Nova cliente"}</DialogTitle>
          <DialogDescription>Dados de contato para lembrar e vender de novo.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          {FIELDS.map(([k, label, ph]) => (
            <div key={k} className={k === "name" || k === "address" ? "sm:col-span-2" : ""}>
              <Label htmlFor={`c-${k}`} className="text-xs">{label}</Label>
              <Input id={`c-${k}`} data-testid={`customer-form-${k}-input`} value={form[k] || ""} onChange={set(k)} placeholder={ph} required={k === "name"} className="mt-1 h-11 rounded-xl" />
            </div>
          ))}
          <div className="sm:col-span-2">
            <Label htmlFor="c-notes" className="text-xs">Observações</Label>
            <Textarea id="c-notes" data-testid="customer-form-notes-input" value={form.notes || ""} onChange={set("notes")} placeholder="Preferências, alergias, sabores favoritos..." className="mt-1 rounded-xl" />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} data-testid="customer-form-cancel-button">Cancelar</Button>
            <Button type="submit" disabled={saving} className="rounded-full px-6" data-testid="customer-form-submit-button">{saving ? "Salvando..." : "Salvar"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
