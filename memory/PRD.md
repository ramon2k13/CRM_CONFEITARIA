# Doce Recall — PRD

## Original problem
SaaS PWA for bakeries/cake shops/home bakers focused on customer retention: store customers, recurring events (birthdays, weddings, anniversaries…), orders with cake photos; Smart Reminder Engine (60/30/15/7 days before, yearly, never expires); Reminder Center; WhatsApp links with template; Dashboard; Analytics; AI module structure; multi-tenant, RBAC (owner/staff); billing-ready plans (Starter 500 / Professional 5000 / Enterprise unlimited, Stripe placeholder); light/dark; mobile-first; installable.

## User choices
- Built-in stack (React + FastAPI + MongoDB) instead of Next.js/Supabase
- Emergent-managed Google login; Portuguese (Brasil), R$
- Emergent managed email (Resend) for daily digest
- Demo bakery "Doces Sonhos" (owner ramonlo204@gmail.com)

## Architecture
- backend: core.py (db, auth deps, storage, email), engine.py (reminder engine + daily job), seed.py (demo tenant), server.py (routes /api/*)
- Tenant isolation: every query scoped by user's tenant_id; RBAC via require_owner
- Cron: .emergent/crons.yml -> POST /api/cron/daily 08:00 America/Sao_Paulo (bearer WEBHOOK_CRON_SECRET, idempotent by run id)
- Object storage for order photos (/api/orders/{id}/files, /api/files/{id})
- frontend: CRA + Tailwind + shadcn, react-query, recharts, next-themes; PWA manifest + sw.js

## Implemented (2026-11-30)
- Auth, onboarding (new users get own tenant; invites join tenant), team invites
- Dashboard KPIs/widgets/chart, Customers (CRUD/search/month filter/archive/detail+timeline), Events, Orders (+photos), Reminder Center (complete/snooze/notes/WhatsApp), Analytics, rule-based AI insights, Billing placeholder, Settings (template, digest, recalc), notifications, dark mode, PWA
- Tested: iteration_1 + iteration_2 (100% after fixes)

## Backlog
- P1: Real Stripe billing; OpenAI-powered messages; pt-BR date picker
- P2: WhatsApp Business API sending; pin CORS origins in production; Supabase migration export if needed
