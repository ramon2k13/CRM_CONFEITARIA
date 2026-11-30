import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

import { api, errMsg, useApi, useRefresh } from "@/lib/api";
import { PageHeader } from "@/components/common";

export default function AccessRequests() {
  const { data, reload } = useApi("/access-requests");

  const refresh = useRefresh();

  if (!data) {
    return (
      <Skeleton className="h-96 rounded-2xl" />
    );
  }

  const approve = async (id) => {
    try {

      await api.post(
        `/access-requests/${id}/approve`
      );

      toast.success(
        "Solicitação aprovada."
      );

      reload?.();
      refresh();

    } catch (err) {

      toast.error(
        errMsg(err)
      );

    }
  };

  const reject = async (id) => {
    try {

      await api.post(
        `/access-requests/${id}/reject`
      );

      toast.success(
        "Solicitação rejeitada."
      );

      reload?.();
      refresh();

    } catch (err) {

      toast.error(
        errMsg(err)
      );

    }
  };

  return (
    <div data-testid="access-requests-page">

      <PageHeader
        eyebrow="Administrativo"
        title="Solicitações de Acesso"
        subtitle="Gerencie os pedidos de entrada na plataforma."
      />

      <div className="space-y-4">

        {(data.items || []).map((item) => (

          <div
            key={item.id}
            className="card-soft p-5"
          >

            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">

              <div>

                <h3 className="font-semibold text-lg">
                  {item.name}
                </h3>

                <p className="text-sm text-muted-foreground">
                  {item.business_name}
                </p>

                <div className="mt-2 space-y-1 text-sm">

                  <p>
                    <strong>Email:</strong> {item.email}
                  </p>

                  <p>
                    <strong>WhatsApp:</strong> {item.whatsapp || "-"}
                  </p>

                  <p>
                    <strong>Instagram:</strong> {item.instagram || "-"}
                  </p>

                  <p>
                    <strong>Status:</strong> {item.status}
                  </p>

                </div>

              </div>

              {item.status === "pending" && (

                <div className="flex gap-2">

                  <Button
                    onClick={() => approve(item.id)}
                  >
                    Aprovar
                  </Button>

                  <Button
                    variant="destructive"
                    onClick={() => reject(item.id)}
                  >
                    Rejeitar
                  </Button>

                </div>

              )}

            </div>

          </div>

        ))}

        {!data.items?.length && (

          <div className="card-soft p-10 text-center text-muted-foreground">

            Nenhuma solicitação encontrada.

          </div>

        )}

      </div>

    </div>
  );
}