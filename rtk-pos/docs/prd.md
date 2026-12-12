# RTK — Product Requirements Document (V1)

**RTK** est un point de vente (POS) restaurant, offline-first, multi-tenant, destiné aux restaurants algériens (devise DZD, UI FR + AR).

---

## 1. Contexte

- Serveur local sur le LAN, pas d'internet obligatoire pour le service courant.
- Jusqu'à 50 téléphones simultanés sur le LAN.
- PWA client installable (Capacitor Android en option).
- Multi-tenant : isolation stricte par `tenant_id` sur toute requête.

---

## 2. Objectifs (critères d'acceptation V1)

| Domaine | Cible |
|---|---|
| Scan QR → menu affiché | < 2 s sur Android d'entrée de gamme |
| Commande validée → ticket KDS | < 1 s |
| Panier partagé sync | < 500 ms entre 2 téléphones |
| Rupture de plat → disparition menu | < 5 s |
| Coupure courant | Reprise < 2 min, zéro perte (SQLite WAL) |
| 1 commande = 1 ticket cuisine | Test sur groupe de 10 convives |
| Addition séparée groupe de 6 | Exact au centime |
| Offre bienvenue | 1 seule fois par n° de téléphone, validée par caisse |
| Installation complète | < 1 h sans technicien |

---

## 3. Rôles

- **manager** : configuration tenant, menu, licences, utilisateurs
- **cashier** : encaissement, validation offre bienvenue, clôture de caisse
- **kitchen** : KDS, statut des articles (to_prepare → in_progress → ready)
- **waiter** : appel serveur, prise de commande
- **client** (PWA) : scan QR, menu, panier partagé, commande

---

## 4. Fonctionnalités V1 (par sprint)

### Sprint 0 — Setup
Monorepo pnpm + TS strict, schéma Drizzle, Fastify + `/health`, PWA Vite.

### Sprint 1 — Auth & multi-tenant
Tenants, users, licenses. Middleware `TenantContext` (tout SELECT filtre par `tenant_id`). Auth JWT + PIN staff. Test d'isolation multi-tenant.

### Sprint 2 — Menu & QR
CRUD menu (gérant). Génération QR (table individuelle / groupe). PWA client `/t/:qr_token` → menu. i18n FR + AR (RTL testé).

### Sprint 3 — Panier & commande
Table sessions + participants. Panier partagé temps réel (WebSocket `cart.updated`). Validation commande → `orders` + `order_items`. Génération 1 ticket cuisine.

### Sprint 4 — KDS & service
KDS (colonnes À préparer / En cours / Prêt). Ticket prêt quand tous articles `ready` (mode `sync_strict`). Notifications serveur/caisse. Statuts temps réel.

### Sprint 5 — Caisse & paiement
Encaissement espèces + CIB/Edahabia. Addition séparée par personne. Clôture de caisse. Export CSV.

### Sprint 6 — Fidélité & bienvenue
Compte fidélité par téléphone. Offre de bienvenue (1 fois par n°, validée par caisse, anti-abus via `coupon_redemptions`). Points par commande.

### Sprint 7 — Mode démo & polish
Mode démo, page état du système, rapport hebdomadaire, APK Android.

---

## 5. Règles métier (non négociables)

1. 1 commande validée = 1 ticket cuisine, quel que soit le nombre de convives.
2. Articles d'un ticket regroupés visuellement côté KDS, avec statut individuel.
3. Le ticket part en salle seulement quand tous les articles sont `ready` (`sync_strict` par défaut).
4. Mode `split_service` : sortie éclatée possible (boissons/entrées d'abord).
5. Mode groupe : un seul panier partagé, articles tagués au prénom du participant.
6. Si écart de préparation > `sync_threshold_min` (8 min par défaut) : proposer retarder / éclaté / équivalent ; le client choisit ou refuse.
7. Offre bienvenue : une seule fois par numéro, validée manuellement par caisse, vérification anti-abus `coupon_redemptions`.
8. Tout SELECT filtre par `tenant_id` (middleware obligatoire).
9. Soft delete obligatoire (`deleted_at`), jamais de `DELETE` sur les tables métier.

---

## 6. Événements WebSocket (temps réel)

`session.joined`, `cart.updated`, `order.created`, `order.status.changed`, `kitchen.ticket.created`, `kitchen.ticket.updated`, `ticket.ready_to_serve`, `table.call`, `menu.availability.changed`, `sync.status`, `system.health.changed`.

---

## 7. Stack

- Serveur : Node.js, Fastify, better-sqlite3, Drizzle ORM, pino, Zod
- Client : Vite, PWA (vite-plugin-pwa), TypeScript strict
- Tests : Vitest (unit + intégration)
- Migrations : Drizzle Kit
