import { Check, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/lib/api";
import { PageHeader } from "@/components/common";

const FEATURES = {
  starter: [
    "Até 500 clientes",
    "Lembretes automáticos",
    "Botão WhatsApp",
    "Fotos dos pedidos",
  ],
  professional: [
    "Até 5.000 clientes",
    "Tudo do Starter",
    "Análises completas",
    "Resumo diário por e-mail",
    "Equipe ilimitada",
  ],
  enterprise: [
    "Clientes ilimitados",
    "Tudo do Professional",
    "API WhatsApp (em breve)",
    "Suporte prioritário",
  ],
};

export default function Billing() {
  const { data } = useApi("/billing");

  if (!data) {
    return <Skeleton className="h-96 rounded-2xl" />;
  }

  const current = data.plans.find(
    (p) => p.id === data.current_plan
  );

  const whatsappNumber = "5521988113206";

  return (
    <div data-testid="billing-page">
      <PageHeader
        eyebrow="Assinatura"
        title="Planos"
        subtitle="Conheça os planos disponíveis para sua confeitaria."
      />

      <div
        className="card-soft mb-6 p-5"
        data-testid="billing-usage"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">
            Plano atual:{" "}
            <span
              className="font-display font-bold text-primary"
              data-testid="billing-current-plan"
            >
              {current?.name}
            </span>
          </p>

          <p className="num text-sm text-muted-foreground">
            {data.customers_used} /{" "}
            {current?.customer_limit
              ? current.customer_limit.toLocaleString("pt-BR")
              : "∞"}{" "}
            clientes
          </p>
        </div>

        <Progress
          value={
            current?.customer_limit
              ? (data.customers_used /
                  current.customer_limit) *
                100
              : 3
          }
          className="mt-3 h-2"
        />

        <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
          <CreditCard className="h-3.5 w-3.5" />
          Alterações de plano são realizadas diretamente com nossa equipe.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {data.plans.map((p) => {
          const isCur = p.id === data.current_plan;
          const pop = p.id === "professional";

          return (
            <div
              key={p.id}
              className={`card-soft relative flex flex-col p-6 ${
                pop
                  ? "border-primary ring-2 ring-primary/30"
                  : ""
              }`}
              data-testid={`plan-card-${p.id}`}
            >
              {pop && (
                <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-1 text-[11px] font-bold text-white">
                  Mais popular
                </span>
              )}

              <p className="font-display text-xl font-bold">
                {p.name}
              </p>

              <p className="num mt-2 font-display text-3xl font-extrabold">
                {p.price.split("/")[0]}
                <span className="text-sm font-medium text-muted-foreground">
                  /mês
                </span>
              </p>

              <ul className="mt-5 flex-1 space-y-2.5 text-sm">
                {FEATURES[p.id].map((f) => (
                  <li
                    key={f}
                    className="flex items-start gap-2"
                  >
                    <Check className="mt-0.5 h-4 w-4 text-success" />
                    {f}
                  </li>
                ))}
              </ul>

              {isCur ? (
                <Button
                  disabled
                  className="mt-6 rounded-full"
                >
                  Plano atual
                </Button>
              ) : (
                <Button
                  variant={pop ? "default" : "outline"}
                  className="mt-6 rounded-full"
                  onClick={() =>
                    window.open(
                      `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
                        `Olá, gostaria de solicitar o plano ${p.name} do Doce Recall.`
                      )}`,
                      "_blank"
                    )
                  }
                >
                  Solicitar plano
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}