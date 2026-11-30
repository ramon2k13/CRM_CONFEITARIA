export const EVENT_TYPES = {
  aniversario_infantil: "Aniversário infantil",
  aniversario_adulto: "Aniversário adulto",
  casamento: "Casamento",
  bodas: "Aniversário de casamento",
  cha_de_bebe: "Chá de bebê",
  formatura: "Formatura",
  corporativo: "Evento corporativo",
  outro: "Outro",
  sem_evento: "Sem evento",
};

export const CATEGORIES = ["Bolo de Aniversário", "Bolo Temático", "Bolo de Casamento", "Doces Finos", "Cupcakes", "Kit Festa", "Torta", "Outros"];

const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const brl = (v) => brlFmt.format(v || 0);

const toDate = (iso) => (iso.length > 10 ? new Date(iso) : new Date(`${iso}T12:00:00`));
export const fmtDate = (iso) => (iso ? toDate(iso).toLocaleDateString("pt-BR") : "—");
export const fmtDayMonth = (iso) => (iso ? toDate(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) : "—");
export const monthLabel = (ym) => new Date(`${ym}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }).replace(".", "");
export const todayISO = () => new Date().toLocaleDateString("sv-SE");

export const daysLabel = (d) => (d === 0 ? "É hoje!" : d === 1 ? "Amanhã" : d < 0 ? `${Math.abs(d)} dias atrás` : `${d} dias`);

export const initials = (name = "") => name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

export const waNumber = (n = "") => {
  const d = (n || "").replace(/\D/g, "");
  if (!d) return "";
  return d.length <= 11 ? `55${d}` : d;
};

export const fillTemplate = (tpl, vars) =>
  (tpl || "").replace(/\{\{\s*customer_name\s*\}\}/g, vars.customer_name || "").replace(/\{\{\s*event_name\s*\}\}/g, vars.event_name || "");

export const waLink = (number, message) => {
  const n = waNumber(number);
  if (!n) return null;
  return `https://wa.me/${n}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
};
