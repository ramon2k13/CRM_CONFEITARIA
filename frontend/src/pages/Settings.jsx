import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Mail, RefreshCw, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/context/AuthContext";
import { api, errMsg, useApi, useRefresh } from "@/lib/api";
import { fillTemplate } from "@/lib/format";
import { Avatar, PageHeader, Section } from "@/components/common";

const ProfileForm = () => {
  const { tenant, setSession, refresh } = useAuth();
  const [f, setF] = useState({ name: "", subtitle: "", instagram: "", message_template: "" });
  useEffect(() => { if (tenant) setF({ name: tenant.name || "", subtitle: tenant.subtitle || "", instagram: tenant.instagram || "", message_template: tenant.message_template || "" }); }, [tenant]);
  const save = async (e) => {
    e.preventDefault();
    try { const { data } = await api.put("/tenant", f); setSession(data); toast.success("Configurações salvas"); } catch (err) { toast.error(errMsg(err)); refresh(); }
  };
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <Section title="Perfil da confeitaria" testId="settings-profile">
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
        <div><Label className="text-xs">Nome</Label><Input value={f.name} onChange={set("name")} required className="mt-1 h-11 rounded-xl" data-testid="settings-name-input" /></div>
        <div><Label className="text-xs">Subtítulo</Label><Input value={f.subtitle} onChange={set("subtitle")} className="mt-1 h-11 rounded-xl" data-testid="settings-subtitle-input" /></div>
        <div className="sm:col-span-2"><Label className="text-xs">Instagram</Label><Input value={f.instagram} onChange={set("instagram")} className="mt-1 h-11 rounded-xl" data-testid="settings-instagram-input" /></div>
        <div className="sm:col-span-2">
          <Label className="text-xs">Modelo de mensagem do WhatsApp</Label>
          <Textarea rows={6} value={f.message_template} onChange={set("message_template")} required className="mt-1 rounded-xl" data-testid="settings-template-input" />
          <p className="mt-1 text-xs text-muted-foreground">Use {"{{customer_name}}"} e {"{{event_name}}"} para personalizar.</p>
        </div>
        <div className="rounded-xl bg-[#DCF8C6] p-3 text-sm text-[#1E1B1D] whitespace-pre-line sm:col-span-2" data-testid="settings-template-preview">
          {fillTemplate(f.message_template, { customer_name: "Ana", event_name: "o aniversário do Pedro" })}
        </div>
        <div className="sm:col-span-2"><Button type="submit" className="rounded-full" data-testid="settings-save-button">Salvar</Button></div>
      </form>
    </Section>
  );
};

const Team = () => {
  const { data } = useApi("/team");
  const refresh = useRefresh();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("staff");
  const invite = async (e) => {
    e.preventDefault();
    try { await api.post("/team/invites", { email, role }); toast.success("Convite criado. Peça para entrar com este e-mail Google."); setEmail(""); refresh(); } catch (err) { toast.error(errMsg(err)); }
  };
  return (
    <Section title="Equipe e permissões" testId="settings-team">
      <ul className="mb-4 space-y-3">
        {(data?.members || []).map((m) => (
          <li key={m.user_id} className="flex items-center gap-3"><Avatar name={m.name} size="h-9 w-9" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{m.name}</p><p className="truncate text-xs text-muted-foreground">{m.email}</p></div><span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground">{m.role === "owner" ? "Proprietária" : "Equipe"}</span></li>
        ))}
        {(data?.invites || []).map((i) => (
          <li key={i.id} className="flex items-center gap-3 opacity-80"><span className="grid h-9 w-9 place-items-center rounded-full border border-dashed"><Mail className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm">{i.email}</p><p className="text-xs text-muted-foreground">Convite pendente · {i.role === "owner" ? "Proprietária" : "Equipe"}</p></div>
            <Button size="icon" variant="ghost" className="rounded-full" onClick={async () => { await api.delete(`/team/invites/${i.id}`); refresh(); }} data-testid={`invite-delete-${i.id}`}><Trash2 className="h-4 w-4" /></Button></li>
        ))}
      </ul>
      <form onSubmit={invite} className="flex flex-col gap-2 sm:flex-row">
        <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@gmail.com" className="h-11 flex-1 rounded-xl" data-testid="invite-email-input" />
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger className="h-11 rounded-xl sm:w-40" data-testid="invite-role-select"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="staff">Equipe</SelectItem><SelectItem value="owner">Proprietária</SelectItem></SelectContent>
        </Select>
        <Button type="submit" className="h-11 rounded-xl" data-testid="invite-submit-button"><UserPlus className="mr-1 h-4 w-4" />Convidar</Button>
      </form>
      <p className="mt-3 text-xs text-muted-foreground">Equipe pode cadastrar clientes, pedidos e eventos. Não acessa planos, análises nem exclui registros.</p>
    </Section>
  );
};

const NotificationsCard = () => {
  const refresh = useRefresh();
  const digest = async () => {
    try { const { data } = await api.post("/notifications/email-digest"); toast.success(data.sent ? `Resumo enviado com ${data.count} lembrete(s)` : "Nenhum lembrete para hoje"); } catch (e) { toast.error(errMsg(e)); }
  };
  const recalc = async () => {
    try { const { data } = await api.post("/reminders/recalculate"); toast.success(`Lembretes recalculados (${data.created} novos)`); refresh(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Section title="Notificações" testId="settings-notifications">
      <p className="text-sm text-muted-foreground">Todos os dias às 8h (horário de Brasília) o Doce Recall gera os lembretes e envia um resumo por e-mail para as proprietárias.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" className="rounded-full" onClick={digest} data-testid="send-digest-button"><Mail className="mr-2 h-4 w-4" />Enviar resumo agora</Button>
        <Button variant="outline" className="rounded-full" onClick={recalc} data-testid="recalculate-reminders-button"><RefreshCw className="mr-2 h-4 w-4" />Recalcular lembretes</Button>
      </div>
    </Section>
  );
};

export default function Settings() {
  const { isOwner, user, tenant } = useAuth();
  return (
    <div data-testid="settings-page">
      <PageHeader eyebrow={tenant?.name} title="Configurações" />
      {isOwner ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <ProfileForm />
          <div className="space-y-6"><Team /><NotificationsCard /></div>
        </div>
      ) : (
        <Section title="Sua conta" testId="settings-staff">
          <p className="text-sm">{user?.name} · {user?.email}</p>
          <p className="mt-2 text-sm text-muted-foreground">Você faz parte da equipe. Configurações da confeitaria são gerenciadas pela proprietária.</p>
        </Section>
      )}
    </div>
  );
}
