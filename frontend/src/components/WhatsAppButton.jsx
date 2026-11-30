import { MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { fillTemplate, waLink } from "@/lib/format";
import { api } from "@/lib/api";

export const WhatsAppButton = ({ number, customerName, eventName, reminderId, compact, testId = "whatsapp-button" }) => {
  const { tenant } = useAuth();
  const msg = eventName ? fillTemplate(tenant?.message_template, { customer_name: customerName?.split(" ")[0], event_name: eventName }) : "";
  const href = waLink(number, msg);

  const onClick = (e) => {
    e.stopPropagation();
    if (!href) {
      e.preventDefault();
      toast.error("Cliente sem número de WhatsApp cadastrado");
      return;
    }
    if (reminderId) api.post(`/reminders/${reminderId}/contacted`).catch(() => {});
  };

  return (
    <a
      href={href || "#"}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      data-testid={testId}
      aria-label="Abrir WhatsApp"
      className={`inline-flex items-center justify-center gap-1.5 rounded-full bg-whatsapp text-white font-semibold shadow-sm transition-transform hover:scale-[1.03] active:scale-95 ${compact ? "h-9 w-9" : "h-9 px-4 text-sm"}`}
    >
      <MessageCircle className="h-4 w-4" />
      {!compact && <span>WhatsApp</span>}
    </a>
  );
};
