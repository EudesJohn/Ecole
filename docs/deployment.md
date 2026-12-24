# Déploiement

## Base de données

Le seul script d’installation et de mise à niveau est `database/schema.sql`.

Ce script n’est pas une migration universelle des anciens schémas : `CREATE TABLE IF NOT EXISTS` ne réconcilie pas toutes les colonnes, types, contraintes ou dépendances des tables déjà présentes. Comparer le schéma réel de la cible avec le script avant toute intervention et faire valider les adaptations nécessaires sur un clone représentatif.

1. Pour une base existante, créer une sauvegarde ou un snapshot cohérent et vérifier qu’il est restaurable. Pour une nouvelle installation, utiliser un projet vierge isolé.
2. Valider d’abord le script sur un clone représentatif, avec les mêmes extensions, rôles et politiques que la cible. Vérifier les résultats et les accès avec des comptes de test.
3. Si le script signale une anomalie, arrêter l’opération. Ne pas contourner les contraintes ni supprimer ou réaffecter automatiquement les données ; faire approuver une correction métier séparée, puis revalider sur clone.
4. Avant application sur la cible, prévoir une fenêtre de maintenance, un responsable, les contrôles après intervention et une restauration testée. N’exécuter le script qu’après validation explicite.

### Exécution du script complet

Dans l’éditeur SQL Supabase du **clone**, vérifier le projet sélectionné, puis exécuter le contenu **intégral** de `database/schema.sql`, sans sélectionner seulement une partie du fichier. Après réussite, effectuer la recette des parcours métier, des droits et de l’isolation entre établissements avec des comptes de test sur ce clone hébergé. Appliquer ensuite le même script intégral à la cible uniquement après sauvegarde cohérente, restauration testée, recette concluante et validation explicite, en vérifiant à nouveau le projet sélectionné. Pour une base neuve, utiliser un projet Supabase vierge isolé disposant de ses rôles et du schéma Auth.

Autre possibilité, depuis la racine du dépôt avec `psql` installé :

```powershell
psql -X --set=ON_ERROR_STOP=1 --dbname="service=ecole_clone" --file="database/schema.sql"
```

Le service PostgreSQL `ecole_clone` est un exemple à configurer au préalable vers le clone vérifié. Configurer une connexion TLS stricte (`sslmode=verify-full`, avec certificat d’autorité de confiance adapté) et fournir les identifiants par un mécanisme sécurisé, jamais dans la ligne de commande, les journaux ou le dépôt. Pour la cible, utiliser un service distinct explicitement vérifié, uniquement après les mêmes prérequis et validations ; ne pas repointer silencieusement le service du clone vers la production.

Le fichier contient déjà `BEGIN` et `COMMIT` : ne pas ajouter `--single-transaction` et ne pas découper son exécution. En cas d’erreur, arrêter l’intervention, analyser la cause et revalider la correction sur clone avant toute nouvelle tentative.

Le retour arrière de la base se fait par restauration du snapshot ou de la sauvegarde validée, jamais en rejouant d’anciens scripts SQL. Coordonner le retour de version de l’application avec celui des données et traiter explicitement les écritures survenues depuis la sauvegarde.

## Vercel

Importer le dépôt avec **Root Directory à la racine du dépôt**, pas `frontend/`. Utiliser **Node.js 24.x**. Le `vercel.json` racine fournit :

- Installation : `npm ci`.
- Build : `npm run build`.
- Répertoire publié : `frontend/dist`.
- API : `api/index.js`, qui exporte l’application de `backend/`.

Ne pas ajouter de configuration Vercel concurrente dans un workspace. Conserver le routage `/api/*` avant le repli SPA.

### Variables d’environnement

Définir les variables dans **Settings → Environment Variables**, pour chaque environnement concerné. Les fichiers `.env` locaux ne sont pas un mode de configuration de la production.

- `VITE_SUPABASE_URL` : publique ; URL du projet Supabase de cet environnement.
- `VITE_SUPABASE_ANON_KEY` : publique ; clé anonyme du même projet, jamais une clé de service.
- `SUPABASE_URL` : serveur ; URL du même projet.
- `SUPABASE_SERVICE_ROLE_KEY` : secret serveur ; ne jamais exposer dans le frontend, les journaux ou le dépôt.
- `APP_ORIGINS` : liste stricte des origines autorisées séparées par des virgules, par exemple `https://ecole.example,https://www.ecole.example`. Aucun chemin, slash final ou joker.
- `UPSTASH_REDIS_REST_URL` : facultative ; URL du stockage partagé prioritaire des quotas.
- `UPSTASH_REDIS_REST_TOKEN` : facultative ; secret serveur associé. Si Upstash est absent ou injoignable, les quotas basculent sur Supabase (`consume_rate_limit`).
- `NODE_ENV` : `production` pour le service de production.

Les variables `VITE_*` doivent être disponibles **pendant le build** : Vercel les transmet à Vite et leurs valeurs sont intégrées aux fichiers statiques. Après modification, reconstruire et redéployer. Ne jamais leur attribuer de secret.

Utiliser des ressources et secrets distincts en Preview et en Production ; une prévisualisation ne doit pas pointer vers la base de production. Autoriser seulement les origines de recette nécessaires, sans joker de domaine.

Si aucun stockage partagé n’est disponible (Upstash en panne et fonction Supabase `consume_rate_limit` absente ou en échec), l’API en production renvoie `503`. Rétablir Upstash ou appliquer le schéma Supabase plutôt que désactiver la protection.

### Supabase et CSP

- Dans le `vercel.json` racine, remplacer l’hôte Supabase existant dans les entrées `https://…` et `wss://…` de `connect-src` par celui du projet cible. Ne pas élargir à tous les hôtes pour contourner un blocage.
- Aligner la configuration Supabase Auth (URL du site et URL de redirection autorisées) sur les domaines explicites utilisés par l’application, y compris le parcours de récupération de compte.
- Valider avec des comptes isolés les accès de chaque rôle et l’impossibilité d’accéder aux données d’un autre établissement. Les tests automatisés locaux ne prouvent pas à eux seuls la configuration Supabase hébergée.

## Contrôles après mise en ligne

Suivre la [checklist de livraison](release-checklist.md). Un `200` sur `/api/health` confirme une réponse de l’API, pas l’intégralité des droits, des données ou des parcours métier.

En cas d’échec : vérifier les journaux expurgés de secrets, les variables du bon environnement, les règles CSP, le routage `/api` et la disponibilité d’Upstash. Ne pas publier de clé ni affaiblir les contrôles pour débloquer une livraison.

## Workflow de disponibilité facultatif

`.github/workflows/keep_alive.yml` effectue une requête REST limitée à Supabase. Il est indépendant de la CI et ne garantit ni disponibilité ni absence de mise en veille. Son activation planifiée nécessite les secrets GitHub `SUPABASE_URL` et `SUPABASE_KEY` ; ce dernier doit contenir uniquement une **clé publique anonyme**, jamais la clé de service. Il n’a pas besoin de droits privilégiés pour lire les données ; les politiques RLS restent applicables. Désactiver ce workflow si cette surveillance n’est pas souhaitée.
