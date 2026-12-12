# RTK — API V1 (OpenAPI spec)

> **Statut** : spécification cible. La mise en œuvre progresse sprint par sprint (Sprint 0 = `/health` uniquement).

```yaml
openapi: 3.0.3
info:
  title: RTK API
  version: 1.0.0
  description: Point de vente restaurant offline-first, multi-tenant (V1)
servers:
  - url: http://localhost:3333
    description: Serveur local LAN

tags:
  - name: health
  - name: tenants
  - name: users
  - name: menu
  - name: tables
  - name: sessions
  - name: carts
  - name: orders
  - name: kitchen
  - name: payments
  - name: loyalty
  - name: system

components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
    pinAuth:
      type: apiKey
      in: header
      name: X-Pin

  Tenant:
    type: object
    properties:
      id: {type: string, format: uuid}
      name: {type: string}
      logo_url: {type: string}
      primary_color: {type: string}
      languages: {type: array, items: {type: string}}
      default_currency: {type: string}
      sync_threshold_min: {type: integer}
      kitchen_mode: {type: string}

  MenuItem:
    type: object
    properties:
      id: {type: string, format: uuid}
      category_id: {type: string, format: uuid}
      name_fr: {type: string}
      name_ar: {type: string}
      price_dzd: {type: integer}  # centimes
      available: {type: boolean}

  Order:
    type: object
    properties:
      id: {type: string, format: uuid}
      session_id: {type: string, format: uuid}
      status: {type: string}  # received | preparing | ready | served | cancelled
      total_dzd: {type: integer}
      service_mode: {type: string}  # sync_strict | split_service | flexible

# ========================================================================
# Health
# ========================================================================
/health:
  get:
    tags: [health]
    summary: Vérifie que le serveur est en ligne
    responses:
      '200':
        content:
          application/json:
            schema:
              type: object
              properties:
                status: {type: string}

# ========================================================================
# Tenants (manager uniquement)
# ========================================================================
/tenants:
  get:
    tags: [tenants]
    security: [{bearerAuth: []}]
    summary: Liste les tenants (filtré par tenant_id du contexte)
    responses:
      '200': {content: {application/json: {schema: {type: array, items: {$ref: '#/components/schemas/Tenant'}}}}}
  post:
    tags: [tenants]
    security: [{bearerAuth: []}]
    summary: Crée un tenant
    requestBody:
      content:
        application/json:
          schema:
            type: object
            required: [name]
            properties:
              name: {type: string}
              primary_color: {type: string}
              default_currency: {type: string}
    responses:
      '201': {$ref: '#/components/schemas/Tenant'}

/tenants/{id}:
  get:
    tags: [tenants]
    security: [{bearerAuth: []}]
    responses:
      '200': {$ref: '#/components/schemas/Tenant'}
  put:
    tags: [tenants]
    security: [{bearerAuth: []}]
    responses:
      '200': {$ref: '#/components/schemas/Tenant'}

# ========================================================================
# Menu (gérant CRUD, client lecture)
# ========================================================================
/menu/categories:
  get:
    tags: [menu]
    summary: Liste les catégories d'un tenant (filtré par tenant_id)
    parameters:
      - in: query
        name: tenant_id
        required: true
        schema: {type: string}
    responses:
      '200': {content: {application/json: {schema: {type: array, items: {$ref: '#/components/schemas/MenuCategory'}}}}}

/menu/items:
  get:
    tags: [menu]
    summary: Liste les plats d'un tenant (filtré par tenant_id + catégorie optionnelle)
    parameters:
      - in: query
        name: tenant_id
        required: true
        schema: {type: string}
      - in: query
        name: category_id
        schema: {type: string}
      - in: query
        name: available
        schema: {type: boolean}
    responses:
      '200': {content: {application/json: {schema: {type: array, items: {$ref: '#/components/schemas/MenuItem'}}}}}

/menu/items/{id}:
  get:
    tags: [menu]
    responses:
      '200': {$ref: '#/components/schemas/MenuItem'}

# ========================================================================
# Tables & QR
# ========================================================================
/tables:
  get:
    tags: [tables]
    security: [{bearerAuth: []}]
    responses:
      '200': {content: {application/json: {schema: {type: array}}}}

/tables/{id}/qr:
  get:
    tags: [tables]
    security: [{bearerAuth: []}]
    summary: Génère / récupère le QR code d'une table
    responses:
      '200': {content: {application/json: {schema: {type: object, properties: {url_token: {type: string}, qr_url: {type: string}}}}}}

/t/{url_token}:
  get:
    tags: [tables]
    summary: Route client PWA : affiche le menu d'une table via son token QR
    responses:
      '200': {content: {application/json: {schema: {type: object}}}}

# ========================================================================
# Sessions & panier (WebSocket temps réel)
# ========================================================================
/sessions:
  post:
    tags: [sessions]
    security: [{bearerAuth: []}]
    summary: Ouvre une session de table
    responses:
      '201': {content: {application/json: {schema: {type: object}}}}

/sessions/{id}/participants:
  post:
    tags: [sessions]
    summary: Un participant rejoint la session (événement WebSocket session.joined)
    responses:
      '201': {content: {application/json: {schema: {type: object}}}}

/carts:
  get:
    tags: [carts]
    summary: Récupère le panier ouvert d'une session
    parameters:
      - in: query
        name: session_id
        required: true
        schema: {type: string}
    responses:
      '200': {content: {application/json: {schema: {type: object}}}}

  post:
    tags: [carts]
    summary: Ajoute un article au panier (événement WebSocket cart.updated)
    responses:
      '201': {content: {application/json: {schema: {type: object}}}}

/carts/{id}/items/{itemId}:
  patch:
    tags: [carts]
    summary: Modifie quantité / notes d'un article du panier
    responses:
      '200': {content: {application/json: {schema: {type: object}}}}

  delete:
    tags: [carts]
    summary: Retire un article du panier
    responses:
      '204': {description: Supprimé}

/carts/{id}/validate:
  post:
    tags: [carts]
    summary: Valide la commande → crée orders + order_items + 1 kitchen ticket
    responses:
      '201': {content: {application/json: {schema: {type: object, properties: {orderId: {type: string}, ticketId: {type: string}}}}}}

# ========================================================================
# Commandes
# ========================================================================
/orders:
  get:
    tags: [orders]
    security: [{bearerAuth: []}]
    parameters:
      - in: query
        name: tenant_id
        required: true
        schema: {type: string}
      - in: query
        name: status
        schema: {type: string}
    responses:
      '200': {content: {application/json: {schema: {type: array, items: {$ref: '#/components/schemas/Order'}}}}}

/orders/{id}:
  get:
    tags: [orders]
    responses:
      '200': {$ref: '#/components/schemas/Order'}

# ========================================================================
# KDS (cuisine)
# ========================================================================
/kitchen/tickets:
  get:
    tags: [kitchen]
    security: [{bearerAuth: []}]
    summary: Liste les tickets cuisine d'un tenant (statuts temps réel)
    responses:
      '200': {content: {application/json: {schema: {type: array}}}}

/kitchen/tickets/{id}/items/{itemId}/status:
  patch:
    tags: [kitchen]
    security: [{bearerAuth: []}]
    summary: Change le statut d'un article cuisine (to_prepare → in_progress → ready)
    responses:
      '200': {content: {application/json: {schema: {type: object}}}}

# ========================================================================
# Caisse & paiement
# ========================================================================
/payments:
  post:
    tags: [payments]
    security: [{bearerAuth: []}, {pinAuth: []}]
    summary: Enregistre un paiement (espèces / CIB / Edahabia)
    responses:
      '201': {content: {application/json: {schema: {type: object}}}}

/cash/register:
  post:
    tags: [payments]
    security: [{bearerAuth: []}]
    summary: Ouvre / clôture une session de caisse
    responses:
      '200': {content: {application/json: {schema: {type: object}}}}

/export/csv:
  get:
    tags: [payments]
    security: [{bearerAuth: []}]
    summary: Export CSV complet (1 clic)
    responses:
      '200': {content: {text/csv: {schema: {type: string}}}}

# ========================================================================
# Fidélité & offre bienvenue
# ========================================================================
/loyalty/accounts:
  post:
    tags: [loyalty]
    summary: Crée ou récupère un compte fidélité par téléphone
    responses:
      '200': {content: {application/json: {schema: {type: object}}}}

/offers:
  get:
    tags: [loyalty]
    security: [{bearerAuth: []}]
    responses:
      '200': {content: {application/json: {schema: {type: array}}}}

/coupon-redemptions:
  post:
    tags: [loyalty]
    security: [{bearerAuth: []}, {pinAuth: []}]
    summary: Valide une offre bienvenue (1 clic caisse, anti-abus vérifié)
    responses:
      '201': {content: {application/json: {schema: {type: object}}}}

# ========================================================================
# Appels serveur & système
# ========================================================================
/staff-calls:
  post:
    tags: [system]
    summary: Un client appelle le serveur (événement WebSocket table.call)
    responses:
      '201': {content: {application/json: {schema: {type: object}}}}

/system/health:
  get:
    tags: [system]
    summary: État du système (alertes, santé des devices)
    responses:
      '200': {content: {application/json: {schema: {type: object}}}}

# ========================================================================
# WebSocket (temps réel)
# ========================================================================
/ws:
  get:
    summary: Connexion WebSocket
    events:
      - session.joined
      - cart.updated
      - order.created
      - order.status.changed
      - kitchen.ticket.created
      - kitchen.ticket.updated
      - ticket.ready_to_serve
      - table.call
      - menu.availability.changed
      - sync.status
      - system.health.changed

security:
  - bearerAuth: []
