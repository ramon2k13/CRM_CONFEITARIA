# Doce Recall - Contexto Completo do Projeto

## Visão Geral

Doce Recall é um CRM SaaS para confeitarias focado em recompra, retenção de clientes e lembretes automáticos para aumentar vendas recorrentes.

Tecnologias utilizadas:

Frontend:
- React
- Tailwind CSS
- Shadcn/UI
- React Router

Backend:
- FastAPI
- Python

Banco:
- MongoDB

Hospedagem:
- Emergent

Domínio:
- app.docerecall.com.br

Status atual:
- MVP Comercial Publicado

---

# Modelo Comercial

Implantação:

R$ 250,00

Mensalidade:

R$ 99,90/mês

Mudança de plano:

Manual via WhatsApp

Pagamento:

Ainda não integrado

Planejamento futuro:

- Mercado Pago
- Webhooks
- Inadimplência automática

---

# Funcionalidades Concluídas

## Clientes

- Cadastro
- Edição
- Arquivamento

## Eventos

- Eventos recorrentes
- Eventos únicos

## Pedidos

- Upload de fotos
- Histórico

## Lembretes

- Automáticos
- WhatsApp

## Dashboard

- KPIs
- Faturamento

## Analytics

- Retenção
- Recompra

## IA

- Baseada em regras
- OpenAI ainda não integrada

---

# KAN-53

## Bloqueio de Cadastro Automático

Arquivo alterado:

backend/server.py

Endpoint:

POST /auth/session

Código anterior:

```python
else:
    tenant_id, role = new_id("tenant"), "owner"
    first = (data.get("name") or "Minha").split()[0]
    await db.tenants.insert_one(...)
```

Código atual:

```python
else:
    raise HTTPException(
        status_code=403,
        detail="Novos cadastros estão temporariamente fechados. Solicite acesso ao administrador."
    )
```

Resultado:

- Apenas usuários existentes entram
- Apenas usuários convidados entram
- Novos usuários recebem bloqueio

Commit:

cb63aeb