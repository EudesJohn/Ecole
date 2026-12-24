# Checklist de livraison

## Avant validation

- [ ] Utiliser Node.js 24.x et installer depuis la racine avec `npm ci`.
- [ ] Exécuter `npm run lint`, `npm test`, `npm run build`, `npm run format:check` et `npm audit --audit-level=moderate` ; traiter les échecs avant livraison.
- [ ] Exécuter `npm run test:pdf` et `npm run test:e2e` (Chromium installé via `npx playwright install chromium`) ; vérifier le rendu des bulletins et les parcours publics du build sur ordinateur et mobile.
- [ ] Vérifier qu’aucun secret, fichier `.env` ou jeu de données personnel ne fait partie de la livraison.
- [ ] Relire les changements de dépendances, de permissions et de configuration d’environnement.
- [ ] Pour toute opération SQL, sauvegarder, tester la restauration puis valider `database/schema.sql` sur un clone ; ne pas poursuivre en cas d’anomalie non résolue et approuvée.

## Recette isolée

- [ ] Utiliser une base et des secrets distincts de la production.
- [ ] Tester connexion, déconnexion, récupération de compte et redirections Supabase Auth.
- [ ] Tester les rôles administrateur, enseignant et parent, y compris les refus d’accès et l’isolation entre établissements.
- [ ] Tester les parcours réellement utilisés : classes, élèves, saisie des notes, bulletins et vérification publique le cas échéant.
- [ ] Vérifier l’accès direct à une route SPA et le routage `/api`.
- [ ] Vérifier sur un vrai téléphone la saisie sans zoom automatique, le défilement avec le clavier ouvert et les boutons de visibilité du mot de passe ; l’émulation Chromium ne valide pas le comportement de Safari sur appareil.
- [ ] Contrôler CSP, absence de secret dans le bundle ou les journaux, origines autorisées et refus des origines non autorisées par CORS.
- [ ] Vérifier les quotas partagés (Upstash ou `consume_rate_limit`), le `429` de dépassement et le `503` lorsque aucun stockage partagé n’est disponible, sur un environnement de test uniquement.

Les tests PGlite et les authentifications simulées ne remplacent pas ces vérifications sur Supabase hébergé.

## Livraison et suivi

- [ ] Faire approuver la version, la fenêtre d’intervention et le responsable du retour arrière.
- [ ] Vérifier la racine Vercel, Node.js 24.x, les variables de Production, les domaines Auth, `APP_ORIGINS` et les hôtes Supabase de la CSP.
- [ ] Confirmer la présence des variables publiques `VITE_*` au build et des secrets exclusivement côté serveur.
- [ ] Après livraison autorisée, contrôler `/api/health` puis un parcours authentifié et les erreurs serveur, sans exposer de données personnelles.
- [ ] Surveiller les erreurs, refus d’accès et quotas ; un simple build ou contrôle de santé réussi ne suffit pas à accepter la livraison.

## Retour arrière

- [ ] Identifier à l’avance la version applicative précédente et sa compatibilité avec le schéma cible.
- [ ] Si les données ou le schéma doivent revenir en arrière, restaurer le snapshot validé ; ne pas rejouer les anciens scripts SQL.
- [ ] Suspendre ou coordonner les écritures pendant l’intervention et traiter la récupération éventuelle des écritures postérieures au snapshot.
- [ ] Refaire les contrôles d’accès, d’isolation et de parcours après restauration avant la reprise du service.
