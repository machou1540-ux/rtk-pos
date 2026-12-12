# RTK — Point de vente restaurant (V1)

Stack : pnpm monorepo, TypeScript strict, Fastify (serveur), Vite + PWA (client), Drizzle + SQLite, Vitest.

## Conventions (spécification, section 8)

- TypeScript strict partout (`strict: true`, `noUncheckedIndexedAccess: true`)
- Zod pour la validation à toutes les frontières (API, WebSocket, formulaire)
- Drizzle pour toutes les requêtes DB (pas de SQL brut sauf migration)
- Noms en anglais dans le code, UI FR + AR via i18n
- Commits : Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`)
- Tests : Vitest pour l'unit + intégration
- Pas de `any` — `unknown` + type guards
- Pas de `console.log` en prod — logger structuré (pino)
- Soft delete obligatoire : `deleted_at` sur les tables métier, jamais de `DELETE`

## Commandes (spécification, section 11)

```bash
pnpm install
pnpm dev               # serveur Fastify + client Vite en parallèle
pnpm --filter server build
pnpm --filter client build
pnpm test
pnpm --filter server db:generate   # régénère les migrations depuis src/db/schema.ts
pnpm --filter server db:migrate    # applique sur dev.sqlite
```

## Règles métier critiques (spécification, section 7)

- 1 commande validée = 1 ticket cuisine, quel que soit le nombre de convives.
- Le ticket ne part en salle que lorsque tous ses articles sont `ready` (mode `sync_strict` par défaut).
- Multi-tenant : tout `SELECT` filtre par `tenant_id` (middleware `TenantContext` obligatoire).
- Pas de fuite entre restaurants — test d'isolation dédié.
- Offre de bienvenue : une seule fois par numéro de téléphone, validée manuellement par la caisse, anti-abus via `coupon_redemptions`.
- Offline-first : aucune requête réseau externe obligatoire pour le service courant.
