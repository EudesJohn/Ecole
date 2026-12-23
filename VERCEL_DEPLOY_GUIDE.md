# Déploiement Vercel

Le guide maintenu est [docs/deployment.md](docs/deployment.md).

Le projet se déploie depuis la **racine du dépôt**, avec **Node.js 24.x**,
`npm ci`, `npm run build` et le répertoire de sortie `frontend/dist`.
L’API passe par `api/index.js` et la configuration `vercel.json` racine.

Avant toute intervention, suivre la [checklist de livraison](docs/release-checklist.md).
