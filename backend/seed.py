import random
from datetime import timedelta, date

from core import db, new_id, now_iso, today_br, DEMO_TENANT_ID, DEMO_OWNER_EMAIL, DEFAULT_TEMPLATE
from engine import run_engine, notify_tenant

DEMO_LOGO = "https://customer-assets-m6fa6gv7.emergentagent.net/job_e1f8f100-858d-4b66-b95d-267dd85389f0/artifacts/dcfac4f3774758c5_463414623_1226625178549387_2101815392680734127_n.jpg"
PHOTOS = [
    "https://images.unsplash.com/photo-1535254973040-607b474cb50d?w=900&q=80",
    "https://images.unsplash.com/photo-1542826438-bd32f43d626f?w=900&q=80",
    "https://images.unsplash.com/photo-1588195538326-c5b1e9f80a1b?w=900&q=80",
    "https://images.unsplash.com/photo-1535141192574-5d4897c12636?w=900&q=80",
    "https://images.unsplash.com/photo-1568827999250-3f6afff96e66?w=900&q=80",
    "https://images.unsplash.com/photo-1626263468007-a9e0cf83f1ac?w=900&q=80",
]

CUSTOMERS = [
    ("Ana Paula Ribeiro", "11987654321", "@anapaularibeiro", "Rua das Flores, 120 - Vila Mariana", "Prefere recheio de ninho com morango"),
    ("Camila Siqueira", "11991234567", "@camilasiqueira", "Av. Paulista, 900 - apto 52", "Sem lactose"),
    ("Rodrigo Alves", "11982345678", "@rodrigoalves", "Rua Augusta, 455", "Ama red velvet"),
    ("Fernanda Costa", "21998765432", "@fecosta", "Rua Voluntários da Pátria, 33", ""),
    ("Juliana Martins", "11976543210", "@jumartins", "Rua Harmonia, 78", "Sempre pede topo personalizado"),
    ("Patrícia Gomes", "11965432109", "", "Rua Cardeal Arcoverde, 1500", ""),
    ("Mariana Oliveira", "11954321098", "@marioliveira", "Rua Oscar Freire, 210", "Filha Sofia adora unicórnios"),
    ("Beatriz Santos", "31987651234", "@biasantos", "Av. Afonso Pena, 3000", ""),
    ("Luciana Ferreira", "11943210987", "@luferreira", "Rua Bela Cintra, 640", "Prefere entregas pela manhã"),
    ("Carla Mendes", "11932109876", "@mendesecia", "Av. Faria Lima, 1800 - Mendes & Cia", "Pedidos corporativos com nota fiscal"),
    ("Renata Lima", "11921098765", "@renatalima", "Rua Teodoro Sampaio, 90", ""),
    ("Tatiane Rocha", "11910987654", "@tatirocha", "Rua Pamplona, 310", "Casou em 2025"),
    ("Gabriela Souza", "11909876543", "@gabisouza", "Rua Haddock Lobo, 55", ""),
    ("Vanessa Carvalho", "11998761234", "@vanessacarvalho", "Rua dos Pinheiros, 700", "Filho Arthur"),
    ("Priscila Barbosa", "11987612345", "", "Rua Girassol, 18", "Não compra há bastante tempo"),
]

# (customer_idx, event_name, event_type, delta_days_to_next, prior_orders, recurring)
EVENTS = [
    (0, "Aniversário do Pedro", "aniversario_infantil", 15, 3, True),
    (1, "Bodas de Camila e Diego", "bodas", 22, 2, True),
    (2, "Aniversário do Rodrigo", "aniversario_adulto", 30, 2, True),
    (3, "Aniversário da Laura", "aniversario_infantil", 7, 2, True),
    (4, "Aniversário do Theo", "aniversario_infantil", 60, 1, True),
    (5, "Aniversário de casamento Patrícia", "bodas", 3, 2, True),
    (6, "Aniversário da Sofia", "aniversario_infantil", 10, 4, True),
    (7, "Formatura da Beatriz", "formatura", 45, 0, False),
    (8, "Aniversário da Luciana", "aniversario_adulto", 90, 1, True),
    (9, "Confraternização Mendes & Cia", "corporativo", 120, 2, True),
    (10, "Aniversário do Miguel", "aniversario_infantil", 200, 1, True),
    (11, "Casamento Tatiane e Bruno", "casamento", 250, 1, True),
    (12, "Aniversário da Gabriela", "aniversario_adulto", -20, 2, True),
    (13, "Aniversário do Arthur", "aniversario_infantil", 5, 1, True),
    (14, "Aniversário da Priscila", "aniversario_adulto", 300, 1, True),
    (0, "Aniversário da Ana Paula", "aniversario_adulto", 150, 1, True),
    (10, "Chá de bebê da Renata", "cha_de_bebe", 35, 0, False),
]

CATEGORY = {
    "aniversario_infantil": "Bolo Temático", "aniversario_adulto": "Bolo de Aniversário", "bodas": "Bolo de Casamento",
    "casamento": "Bolo de Casamento", "corporativo": "Kit Festa", "formatura": "Doces Finos", "cha_de_bebe": "Cupcakes",
}
THEMES = ["Patrulha Canina", "Floral rosé", "Naked cake frutas vermelhas", "Super-heróis", "Safari", "Unicórnio",
          "Minimalista branco e dourado", "Frozen", "Red velvet clássico", "Futebol", "Princesas", "Tropical"]


def _shift_year(d: date, years: int) -> date:
    try:
        return d.replace(year=d.year + years)
    except ValueError:
        return d.replace(year=d.year + years, day=28)


async def seed_tenant(tenant_id: str):
    rnd = random.Random(tenant_id)
    today = today_br()
    cust_ids = []
    for i, (name, phone, ig, addr, notes) in enumerate(CUSTOMERS):
        cid = new_id("cus")
        cust_ids.append(cid)
        created = (today - timedelta(days=900 - i * 40)).isoformat()
        await db.customers.insert_one({
            "id": cid, "tenant_id": tenant_id, "name": name, "phone": phone, "whatsapp": phone, "instagram": ig,
            "email": name.split()[0].lower() + "@exemplo.com.br", "address": addr, "notes": notes,
            "archived": False, "created_at": created,
        })
    order_count = 0
    for ci, ename, etype, delta, prior, recurring in EVENTS:
        nxt = today + timedelta(days=delta)
        last = nxt if delta < 0 else _shift_year(nxt, -1)
        base = _shift_year(last, -(prior - 1)) if prior > 0 else nxt
        eid = new_id("evt")
        await db.events.insert_one({
            "id": eid, "tenant_id": tenant_id, "customer_id": cust_ids[ci], "event_name": ename, "event_type": etype,
            "event_date": base.isoformat(), "recurring": recurring, "reminder_schedule": [60, 30, 15, 7],
            "created_at": now_iso(),
        })
        for k in range(prior):
            occ = _shift_year(last, -k)
            if ci == 14:
                occ = today - timedelta(days=560)
            oid = new_id("ord")
            await db.orders.insert_one({
                "id": oid, "tenant_id": tenant_id, "customer_id": cust_ids[ci], "event_id": eid,
                "order_date": (occ - timedelta(days=12)).isoformat(), "delivery_date": occ.isoformat(),
                "total_value": float(rnd.randrange(180, 980, 10)), "product_category": CATEGORY[etype],
                "theme": rnd.choice(THEMES), "description": f"{CATEGORY[etype]} para {ename.lower()}",
                "notes": "", "created_at": now_iso(),
            })
            await db.files.insert_one({"id": new_id("fil"), "tenant_id": tenant_id, "order_id": oid, "kind": "cake",
                                       "file_url": PHOTOS[order_count % len(PHOTOS)], "storage_path": None,
                                       "is_deleted": False, "created_at": now_iso()})
            order_count += 1
    for j in range(5):
        d = today - timedelta(days=min(j * 3, today.day - 1))
        ci = (j * 3) % len(cust_ids)
        oid = new_id("ord")
        cat = ["Doces Finos", "Cupcakes", "Bolo de Aniversário", "Kit Festa", "Torta"][j]
        await db.orders.insert_one({
            "id": oid, "tenant_id": tenant_id, "customer_id": cust_ids[ci], "event_id": None,
            "order_date": d.isoformat(), "delivery_date": (d + timedelta(days=4)).isoformat(),
            "total_value": float(rnd.randrange(120, 650, 10)), "product_category": cat, "theme": rnd.choice(THEMES),
            "description": f"{cat} sob encomenda", "notes": "", "created_at": now_iso(),
        })
        await db.files.insert_one({"id": new_id("fil"), "tenant_id": tenant_id, "order_id": oid, "kind": "cake",
                                   "file_url": PHOTOS[(j + 2) % len(PHOTOS)], "storage_path": None,
                                   "is_deleted": False, "created_at": now_iso()})
    await run_engine(tenant_id, today - timedelta(days=5))
    await run_engine(tenant_id, today)
    tenant = await db.tenants.find_one({"id": tenant_id}, {"_id": 0})
    await notify_tenant(tenant, today, send_mail=False)


async def ensure_demo_tenant():
    if await db.tenants.find_one({"id": DEMO_TENANT_ID}):
        return
    await db.tenants.insert_one({
        "id": DEMO_TENANT_ID, "name": "Doces Sonhos", "subtitle": "Confeitaria Artesanal", "logo_url": DEMO_LOGO,
        "plan": "professional", "message_template": DEFAULT_TEMPLATE, "instagram": "@docessonhos",
        "created_at": now_iso(),
    })
    await db.invites.update_one({"email": DEMO_OWNER_EMAIL.lower(), "tenant_id": DEMO_TENANT_ID},
                                {"$setOnInsert": {"id": new_id("inv"), "role": "owner", "created_at": now_iso()}}, upsert=True)
    await seed_tenant(DEMO_TENANT_ID)
