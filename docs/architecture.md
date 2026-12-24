# Architecture

## Organisation

Le workspace racine partage un verrou npm entre `frontend/` et `backend/`. Node.js 24.x est la version de référence. Les dépendances s’installent avec `npm ci` depuis la racine.

```text
Navigateur
  ├─ interface React / Vite (frontend/dist)
  ├─ Supabase : authentification et accès autorisés par RLS
  └─ /api/*
       └─ Express (backend/src/app.js)
            ├─ Supabase : identité, données, opérations serveur et quotas partagés
            └─ Upstash Redis : quotas partagés prioritaires (facultatif)
```

En local, `backend/src/index.js` écoute sur l’interface de boucle locale ; le serveur de développement Vite relaie `/api`. Sur Vercel, `api/index.js` exporte l’application Express sans démarrer d’écouteur. Le `vercel.json` racine route l’API avant le repli vers `index.html` de la SPA et publie `frontend/dist`.

## Frontières de confiance

- Le navigateur ne reçoit que la configuration publique `VITE_*`. Toute donnée intégrée au build est publique.
- La clé de service Supabase reste côté serveur. Les routes privilégiées doivent vérifier l’identité, le rôle et l’établissement concerné ; CORS n’est pas un mécanisme d’autorisation.
- `APP_ORIGINS` est une liste stricte d’origines explicites. Ne pas remplacer cette liste par un joker pour résoudre un problème de configuration.
- Les accès directs aux données depuis le navigateur reposent sur les politiques RLS et les droits SQL, pas sur le seul filtrage de l’interface.
- En production, les quotas reposent sur un stockage partagé : Upstash s’il est configuré et joignable, sinon la fonction SQL Supabase `consume_rate_limit`. Si aucun stockage partagé ne répond, l’API renvoie `503`, sans repli sur un compteur local par instance.
- Les en-têtes de sécurité et la CSP du site sont définis dans le `vercel.json` racine ; l’hôte Supabase de `connect-src` doit correspondre au projet utilisé.

## Données et validation

`database/schema.sql` est le point d’entrée SQL unique pour l’installation et la mise à niveau. Les anomalies doivent bloquer l’application du schéma plutôt que déclencher une suppression, une fusion ou une correction arbitraire des données. Toute résolution d’anomalie nécessite une décision explicite et une validation sur clone.

Les tests `node:test` couvrent des comportements frontend, serveur et SQL sous PGlite. Les simulations d’authentification et l’environnement SQL local ne remplacent pas une recette sur Supabase : valider notamment les rôles réels, les politiques RLS, l’isolation entre établissements et les parcours d’authentification.

Voir le [déploiement](deployment.md) et la [checklist de livraison](release-checklist.md) avant toute intervention sur un environnement partagé.
