import { BellRing, CalendarHeart, Camera, LineChart, MessageCircle, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/AppShell";

const HERO = "https://images.unsplash.com/photo-1535254973040-607b474cb50d?w=1200&q=80";
const FEATURES = [
  [BellRing, "Lembretes inteligentes", "60, 30, 15 e 7 dias antes de cada aniversário, casamento ou chá de bebê."],
  [MessageCircle, "WhatsApp em 1 toque", "Mensagem pronta e personalizada para cada cliente."],
  [Camera, "Fotos de cada bolo", "Histórico visual do que a cliente amou no ano passado."],
  [LineChart, "Vendas que se repetem", "Faturamento, ticket médio e taxa de clientes que voltam."],
  [CalendarHeart, "Datas que nunca expiram", "Eventos recorrentes geram lembretes todo ano, para sempre."],
  [Smartphone, "App no seu celular", "Instale no Android ou iPhone, direto do navegador."],
];

const login = () => {
  // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
  const redirectUrl = window.location.origin + "/dashboard";
  window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
};

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
    <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
  </svg>
);

export default function Landing() {
  return (
    <div className="soft-bg min-h-screen">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <img src="/icon-192.png" alt="Doce Recall" className="h-9 w-9 rounded-xl" />
          <span className="font-display text-xl font-bold">Doce Recall</span>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button variant="outline" className="rounded-full" onClick={login} data-testid="header-login-button">Entrar</Button>
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-16 pt-6 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:pt-12">
        <div className="fade-up">
          <span className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-semibold text-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" /> Para confeitarias, docerias e boleiras
          </span>
          <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            Nunca mais esqueça <span className="bg-gradient-to-r from-primary to-[#F06292] bg-clip-text text-transparent">o aniversário</span> de uma cliente.
          </h1>
          <p className="mt-5 max-w-xl text-base text-muted-foreground sm:text-lg">
            O Doce Recall guarda cada data especial e avisa você antes que ela volte — para oferecer o bolo do próximo ano pelo WhatsApp e vender de novo.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button onClick={login} data-testid="google-login-button" className="h-12 gap-3 rounded-full bg-foreground px-6 text-base text-background hover:bg-foreground/90">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-white"><GoogleIcon /></span>
              Entrar com Google
            </Button>
            <span className="text-sm text-muted-foreground">Grátis para começar · sem cartão</span>
          </div>
        </div>
        <div className="relative fade-up" style={{ animationDelay: "120ms" }}>
          <div className="overflow-hidden rounded-[2rem] border-4 border-card shadow-2xl shadow-primary/20">
            <img src={HERO} alt="Bolo decorado com flores" className="aspect-[4/5] w-full object-cover" />
          </div>
          <div className="card-soft absolute -left-4 bottom-10 w-64 p-4 backdrop-blur sm:-left-10">
            <p className="eyebrow">Lembrete de hoje</p>
            <p className="mt-1 font-display font-semibold">Aniversário do Pedro</p>
            <p className="text-sm text-muted-foreground">Ana Paula · faltam 15 dias</p>
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-whatsapp px-3 py-1.5 text-xs font-semibold text-white"><MessageCircle className="h-3.5 w-3.5" /> Enviar oferta</div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 pb-20 sm:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([Icon, t, d], i) => (
            <div key={t} className="card-soft p-6 fade-up" style={{ animationDelay: `${i * 60}ms` }}>
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-secondary text-primary"><Icon className="h-5 w-5" /></span>
              <h3 className="mt-4 font-display text-lg font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{d}</p>
            </div>
          ))}
        </div>
      </section>
      <footer className="border-t py-8 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} Doce Recall · Fidelização para confeitarias</footer>
    </div>
  );
}
