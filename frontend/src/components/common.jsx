export const PageHeader = ({ eyebrow, title, subtitle, actions }) => (
  <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between fade-up">
    <div>
      {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-muted-foreground sm:text-base">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
);

export const KpiCard = ({ icon: Icon, label, value, hint, highlight, testId }) => (
  <div data-testid={testId} className={`card-soft p-4 sm:p-5 fade-up ${highlight ? "bg-gradient-to-br from-primary to-[#F06292] text-white border-transparent" : ""}`}>
    <div className="flex items-center justify-between">
      <span className={`text-xs font-medium ${highlight ? "text-white/85" : "text-muted-foreground"}`}>{label}</span>
      {Icon && (
        <span className={`grid h-8 w-8 place-items-center rounded-xl ${highlight ? "bg-white/20" : "bg-secondary text-primary"}`}>
          <Icon className="h-4 w-4" />
        </span>
      )}
    </div>
    <div className="num mt-3 font-display text-2xl font-bold tracking-tight sm:text-[28px]">{value}</div>
    {hint && <div className={`mt-1 text-xs ${highlight ? "text-white/80" : "text-muted-foreground"}`}>{hint}</div>}
  </div>
);

export const EmptyState = ({ icon: Icon, title, text, action, testId }) => (
  <div data-testid={testId} className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-card/50 px-6 py-12 text-center">
    {Icon && <span className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary"><Icon className="h-6 w-6" /></span>}
    <p className="font-display text-lg font-semibold">{title}</p>
    {text && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const Avatar = ({ name, size = "h-10 w-10" }) => (
  <span className={`${size} grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-blossom to-primary/70 font-display text-sm font-bold text-white`}>
    {(name || "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase()}
  </span>
);

export const DaysPill = ({ days }) => {
  const tone = days <= 7 ? "bg-primary text-white" : days <= 15 ? "bg-warning/15 text-amber-700 dark:text-amber-300" : "bg-secondary text-secondary-foreground";
  return <span className={`num inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{days === 0 ? "Hoje" : `${days} dias`}</span>;
};

export const Section = ({ title, action, children, className = "", testId }) => (
  <section data-testid={testId} className={`card-soft p-4 sm:p-6 fade-up ${className}`}>
    <div className="mb-4 flex items-center justify-between gap-2">
      <h2 className="font-display text-base font-semibold md:text-lg">{title}</h2>
      {action}
    </div>
    {children}
  </section>
);
