import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { api, errMsg } from "@/lib/api";

export default function RequestAccess() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    whatsapp: "",
    business_name: "",
    instagram: "",
  });

  const update =
  (field) =>
  (e) => {
    setForm((old) => ({
      ...old,
      [field]: e.target.value,
    }));
  };

  const submit = async (e) => {
    e.preventDefault();

    try {
      await api.post("/access-request", form);

      toast.success(
        "Solicitação enviada com sucesso!"
      );

      setForm({
        name: "",
        email: "",
        whatsapp: "",
        business_name: "",
        instagram: "",
      });
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  return (
    <div className="mx-auto max-w-2xl p-6">
      <div className="card-soft p-8">

        <h1 className="mb-2 text-3xl font-bold">
          Solicitar acesso
        </h1>

        <p className="mb-6 text-muted-foreground">
          Os cadastros estão fechados no momento.
          Preencha seus dados e entraremos em contato
          para liberar sua confeitaria.
        </p>

        <form
          onSubmit={submit}
          className="space-y-4"
        >
          <Input
            placeholder="Seu nome"
            value={form.name}
            onChange={update("name")}
            required
          />

          <Input
            type="email"
            placeholder="Seu e-mail"
            value={form.email}
            onChange={update("email")}
            required
          />

          <Input
            placeholder="WhatsApp"
            value={form.whatsapp}
            onChange={update("whatsapp")}
          />

          <Input
            placeholder="Nome da confeitaria"
            value={form.business_name}
            onChange={update("business_name")}
            required
          />

          <Input
            placeholder="Instagram"
            value={form.instagram}
            onChange={update("instagram")}
          />

          <Button
            type="submit"
            className="w-full"
          >
            Solicitar acesso
          </Button>
        </form>

      </div>
    </div>
  );
}