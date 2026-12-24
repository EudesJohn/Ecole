# École

Application de gestion scolaire : établissements, classes, élèves, notes et bulletins, avec des espaces d’administration, d’enseignement et de consultation parentale.

## Structure

- `frontend/` : interface React construite avec Vite.
- `backend/` : API Express et tests serveur.
- `api/index.js` : point d’entrée de l’API sur Vercel.
- `database/schema.sql` : script SQL unique pour une nouvelle installation ou une mise à niveau.
- `docs/` : architecture, déploiement et procédure de livraison.
- `legal/` : documents juridiques.

Le dépôt utilise les workspaces npm ; les installations et vérifications se lancent depuis sa racine avec **Node.js 24.x**.

## Installation locale

```powershell
npm ci
Copy-Item frontend/.env.example frontend/.env
Copy-Item backend/.env.example backend/.env
```

Renseigner les fichiers créés, sans les committer :

- `frontend/.env` : `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`, URL et clé publique Supabase. Ces valeurs sont intégrées au JavaScript livré au navigateur.
- `backend/.env` :
  - `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` : accès serveur ; la clé de service est un secret et ne doit jamais porter le préfixe `VITE_`.
  - `APP_ORIGINS` : origines autorisées, séparées par des virgules, sans chemin ni joker ; par exemple `http://127.0.0.1:5173`.
  - `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN` : limites de débit partagées via Upstash Redis (prioritaire s’il est joignable). En production, le quota partagé bascule sur la fonction Supabase `consume_rate_limit` si Upstash est indisponible ; un compteur mémoire n’est utilisé qu’en développement sans stockage partagé.
  - `PORT` : port local de l’API, `3001` par défaut.

Préparer un projet Supabase de développement selon le [guide de déploiement](docs/deployment.md#base-de-données). Ne jamais utiliser la base de production pour les essais locaux.

Ouvrir deux terminaux à la racine :

```sh
npm run dev:api
```

```sh
npm run dev
```

L’interface est accessible sur `http://127.0.0.1:5173`. Vite transmet `/api` à `http://127.0.0.1:3001` ; conserver ce port ou adapter explicitement le proxy si `PORT` change.

## Vérifications

```sh
npm run lint
npm test
npm run test:pdf
npm run build
npm run format:check
npm audit --audit-level=moderate
npx playwright install chromium
npm run test:e2e
```

`npm test` utilise `node:test`, avec PGlite pour les tests SQL. L’authentification est simulée dans certains tests : leur réussite ne prouve pas le bon fonctionnement complet de Supabase Auth, de ses rôles et de ses politiques RLS en environnement hébergé. Effectuer aussi les contrôles de recette sur un projet isolé.

`npm run format` applique le formatage ; `npm run check` regroupe lint, tests et build, mais pas le contrôle de formatage ni l’audit des dépendances.

## Documentation

- [Architecture](docs/architecture.md)
- [Déploiement et base de données](docs/deployment.md)
- [Checklist de livraison et retour arrière](docs/release-checklist.md)

`npm run test:pdf` vérifie le rendu réel de bulletins primaire et secondaire sans accès réseau.
`npm run test:e2e` reconstruit l’interface avec des valeurs publiques fictives, puis teste ce build sur ordinateur et mobile avec Chromium. Les requêtes externes sont simulées : aucun compte ni secret de production n’est nécessaire. Les tests couvrent notamment la connexion, la récupération de compte, la recherche d’école, les refus d’accès et la récupération après un téléchargement de page échoué. Les traces et captures d’échec sont écrites dans `test-results/` (ignoré par Git).

La CI exécute aussi ces contrôles PDF et navigateur sans déployer ni accéder à la production. Les diagnostics navigateur d’une CI en échec sont conservés sept jours. Une compilation réussie ne constitue pas une validation de mise en production.
