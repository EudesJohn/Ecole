# Validation sécurité et fonctionnelle — 23 décembre 2026

## Décision

**Mise en production non validée.** Les contrôles locaux réussis ne prouvent ni l’absence de toute faille ni la recette exhaustive des espaces administration, professeur et parent. Aucune migration distante ni aucun déploiement exécuté lors de cette intervention.

## Périmètre

- JavaScript : React/Vite, Express, validation Zod et clients Supabase.
- SQL : schéma PostgreSQL, privilèges, politiques RLS et fonctions serveur.
- Frontières de confiance : HTTP public, paramètres de bulletin, jeton utilisateur, profil et établissement, API serveur privilégiée, accès direct Supabase et environnement de déploiement.
- Contrôles ASVS concernés : authentification et sessions (V2/V3), autorisations (V4), validation (V5), erreurs (V7), confidentialité (V8), logique métier (V11), API (V13) et configuration (V14).

## Constat confirmé et corrigé

### SCR-001 — Lecture publique des restrictions internes des établissements

- **Sévérité :** moyenne.
- **CWE :** CWE-200, exposition d’informations ; ASVS V4.1.3 et V8.
- **Emplacement :** privilèges et politique `schools_read` dans `database/schema.sql`.
- **Preuve avant correction :** un rôle anonyme pouvait lire `restriction_reason` pour une école synthétique suspendue dans PostgreSQL embarqué.
- **Correction :** aucun droit direct anonyme sur `schools`, lecture authentifiée limitée à l’école du profil ou au super-administrateur, champs internes réservés au serveur. Le statut de sa propre école reste lisible pour refuser une connexion à un établissement bloqué.
- **Régression :** anciens privilèges de table/colonnes et ancienne politique permissive simulés avant réapplication du schéma ; refus anonyme, isolation des trois rôles, absence d’école, super-administrateur et accès serveur vérifiés.
- **Statut :** corrigé dans le dépôt ; application à la base hébergée non effectuée.
- **Retour arrière :** sauvegarde et restauration testées avant SQL ; ne pas rétablir les privilèges publics vulnérables pour contourner une régression.

## Contrôles exécutés

| Contrôle                                         | Résultat                                             | Limite                                                          |
| ------------------------------------------------ | ---------------------------------------------------- | --------------------------------------------------------------- |
| Tests Node après correction SQL et ajouts métier | 69 réussis, aucun échec                              | Inclut les tests parents du runner, pas 69 parcours utilisateur |
| PDF réel                                         | 1 test réussi, primaire et secondaire                | Pas de contrôle visuel ou de téléchargement connecté            |
| Playwright                                       | 20 réussis : 10 scénarios sur bureau et mobile émulé | API/Auth interceptées ; aucun tableau de bord connecté validé   |
| Lint                                             | Réussi, zéro avertissement autorisé                  | Analyse statique                                                |
| Build                                            | Réussi                                               | Avertissement de taille du bundle PDF, sans échec               |
| Formatage                                        | Réussi après correction ciblée                       | N’évalue pas la sécurité                                        |
| Audit npm                                        | 0 vulnérabilité connue signalée                      | N’exclut pas les vulnérabilités inconnues ou applicatives       |
| Recherche ciblée de secrets dans le bundle       | Trois valeurs sensibles locales vérifiées absentes   | Pas une preuve d’absence de tout secret                         |

La suite Node et le rendu PDF ont été réexécutés après les ajouts métier avec Node **24.24.0** : **70 réussis, aucun échec**. Lint, suite standard et build ont également réussi avec Node 24 ; les 20 tests Playwright ont été relancés avec succès sous Node 24.

Neuf scénarios supplémentaires dans `backend/test/api-security.test.js` couvrent la lecture de classe filtrée par établissement, l’enregistrement des absences avec le client JWT utilisateur, le rejet des établissements falsifiés et des données invalides, le refus parent vers les routes professeur, la confidentialité des erreurs d’absence, la création réussie d’un professeur avec ses affectations, le refus d’une classe étrangère lors de la création d’élève, le bulletin valide avec moyenne zéro et période explicite, et le rejet des références de bulletin invalides. Ces tests utilisent des frontières Supabase simulées strictes ; ils ne constituent pas une recette connectée complète.

### Couverture par rôle

| Rôle                 | Vérifié localement                                                                                                                                    | Reste à valider sur recette isolée                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Administration       | Refus sans connexion, permissions API ciblées, réinitialisation bornée au tenant, rollback de création, contraintes SQL et suppression de dépendances | Connexion réussie, CRUD classe/matière/prof/élève, paramètres, identifiants utilisables, relecture après sauvegarde |
| Professeur           | Refus sans connexion, calculs et préparation des notes/présences, isolation SQL, refus d’écriture non affectée, client JWT utilisateur                | Connexion, sélection classe/matière/période, notes, appel, cahier, relecture, exports                               |
| Parent               | Connexion invalide, conversion matricule/email, accès SQL limité à son enfant, calculs et vérification mensuelle                                      | Connexion réussie, écrans notes/absences/cahier, changements de période, PDF et QR complets                         |
| Super-administration | Refus des administrateurs ordinaires, sélection d’école, rollback et protections SQL de suppression                                                   | Gestion connectée des écoles et effet sur sessions déjà ouvertes                                                    |

PGlite exécute réellement SQL/RLS, mais avec Auth et contexte utilisateur reconstruits. Les tests API utilisent Express réel et Supabase simulé. Aucun de ces tests ne remplace Supabase Auth/PostgREST hébergé.

## Points ouverts avant livraison

1. **Recette fonctionnelle :** exécuter avec deux écoles fictives le parcours administration → création → professeur → notes/appel/cahier → parent → PDF → QR ; vérifier refus entre rôles, sessions expirées, erreurs réseau et persistance.
2. **Confidentialité des bulletins :** la référence publique persistante est attachée à l’élève, pas à un bulletin émis précis. La possession d’un lien permet de demander d’autres périodes disponibles. Faire valider explicitement ce modèle de partage avant publication ; son adéquation métier n’est pas établie par les tests.
3. **Hygiène des secrets :** des identifiants super-administrateur sont présents dans un fichier d’environnement frontend local ignoré par Git, sans préfixe `VITE_`. Leur exposition dans le bundle n’a pas été constatée. Les déplacer vers un stockage serveur approprié et évaluer une rotation s’ils ont déjà été partagés ou exposés. Aucune valeur n’est consignée ici.
4. **Migration :** sauvegarde/restauration, comparaison du schéma réel et essai sur clone non établis. `CREATE TABLE IF NOT EXISTS` ne réconcilie pas toutes les structures historiques.
5. **Vercel :** accès distant non confirmé ; métadonnées locales faisant référence à l’ancienne racine `Frontend`. Vérifier racine du dépôt, projet cible, Node 24 et variables distantes, notamment Upstash et les origines.
6. **Automatisation :** la CI existante ne lance pas les tests navigateur et PDF ; les exécuter explicitement avant livraison.

## Migration à préparer

Le fichier maintenu est **`database/schema.sql`**, intégralement. Suivre `docs/deployment.md`, d’abord sur un clone puis seulement sur la cible validée. Ne pas rejouer les anciens scripts supprimés. Le correctif de droits est inclus dans ce fichier ; il n’est pas encore appliqué en production.
