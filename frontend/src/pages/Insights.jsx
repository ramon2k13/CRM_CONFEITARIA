import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Copy, Gift, Sparkles, TrendingDown, Trophy, CalendarHeart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/lib/api";
import { brl } from "@/lib/format";
import { EmptyState, PageHeader } from "@/components/common";

const KIND = {
  loyal: { icon: Trophy, label: "Cliente fiel", tone: "bg-success/15 text-green-700 dark:text-green-300" },
  inactive: { icon: TrendingDown, label: "Reativar", tone: "bg-warning/15 text-amber-700 dark:text-amber-300" },
  upcoming: { icon: CalendarHeart, label: "Oportunidade", tone: "bg-secondary text-secondary-foreground" },
};

const InsightCard = ({ i, idx }) => {
  const k = KIND[i.kind];
  return (
    <div className="card-soft flex flex-col p-5 fade-up" data-testid={`insight-card-${idx}`}>
      <div className="flex items-center justify-between">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${k.tone}`}><k.icon className="h-3.5 w-3.5" />{k.label}</span>
        <span className="num text-xs text-muted-foreground">Potencial {brl(i.predicted_revenue)}</span>
      </div>
      <Link to={`/customers/${i.customer_id}`} className="mt-3 font-display text-lg font-semibold hover:text-primary">{i.customer_name}</Link>
      <p className="mt-1 text-sm text-muted-foreground">{i.text}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {i.upsells.map((u) => <span key={u} className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs"><Gift className="h-3 w-3 text-primary" />{u}</span>)}
      </div>
      {i.suggested_message && (
        <div className="mt-4 rounded-xl bg-muted/60 p-3 text-xs whitespace-pre-line">
          {i.suggested_message}
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="outline" className="h-8 rounded-full" onClick={() => { navigator.clipboard?.writeText(i.suggested_message); toast.success("Mensagem copiada!"); }} data-testid={`insight-copy-${idx}`}><Copy className="mr-1 h-3.5 w-3.5" />Copiar</Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default function Insights() {
  const { data } = useApi("/ai/insights");
  if (!data) return <Skeleton className="h-96 rounded-2xl" />;
  return (
    <div data-testid="insights-page">
      <PageHeader eyebrow="Doce Recall IA" title="Insights de retenção" subtitle="Análise de clientes, mensagens sugeridas e oportunidades de upsell." />
      <div className="card-soft mb-6 flex items-start gap-3 bg-gradient-to-r from-secondary to-card p-4" data-testid="ai-status-banner">
        <Sparkles className="mt-0.5 h-5 w-5 text-primary" />
        <div className="text-sm">
          <p className="font-semibold">Modo inteligente por regras ativo</p>
          <p className="text-muted-foreground">A estrutura de IA está pronta. Ao conectar a OpenAI, as mensagens serão escritas de forma personalizada para cada cliente. Status: <span className="font-semibold">{data.provider}</span></p>
        </div>
      </div>
      {data.insights.length === 0 ? <EmptyState icon={Sparkles} title="Sem insights ainda" text="Registre pedidos e eventos para receber recomendações." testId="insights-empty" />
        : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.insights.map((i, idx) => <InsightCard key={idx} i={i} idx={idx} />)}</div>}
    </div>
  );
}

