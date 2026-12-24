# 🎒 GUIDE DE L'AGENT — VENDRE ET DÉFENDRE LA PLATEFORME DE GESTION SCOLAIRE

> **Document de travail interne** — remis à l'agent qui rencontre les chefs d'établissement.
> Date de rédaction : décembre 2026 · À lire une fois en entier, puis garder la **Fiche terrain (page 1)**, la **Démo guidée** et la **Foire aux objections** sous la main.
>
> ✅ Tous les arguments de ce guide sont **vérifiés dans le code et les documents juridiques** du projet.
> ⚠️ Tout ce qui est entre `[CROCHETS]` ou marqué **🟡 À COMPLÉTER** doit être rempli par l'éditeur avant un rendez-vous. **Ne jamais inventer un chiffre, un label ou une certification.**

---

## 1. FICHE TERRAIN — À RELIRE 2 MINUTES AVANT LA RENCONTRE

### Le pitch en 30 secondes
> « Votre école passe du papier et d'Excel à une plateforme unique : les enseignants saisissent les notes, les absences et le cahier de texte ; les bulletins à votre en-tête sont générés automatiquement avec le vrai système de calcul béninois ; les parents consultent tout sur leur téléphone avec un matricule et un code PIN ; et chaque bulletin porte un QR code qui permet de vérifier son authenticité. C'est rapide à mettre en place, sécurisé, et vos données restent votre propriété. »

### Le pitch en 2 minutes
> « Aujourd'hui, dans la plupart des écoles, les notes sont dans des cahiers et sur Excel, les bulletins se recopient à la main, les parents appellent pour connaître une moyenne, et rien ne prouve qu'un bulletin présenté n'a pas été retouché.
> Notre plateforme remplace tout cela par un espace en ligne, sans installation : la direction crée les classes et les matières avec leurs coefficients ; chaque professeur saisit ses notes et fait l'appel depuis son téléphone ou son ordinateur ; la plateforme calcule les moyennes, les classements et génère des bulletins PDF professionnels à l'en-tête de l'école ; le parent se connecte avec le matricule de son enfant et un code PIN et voit les notes, les absences, les cours et les alertes en temps réel ; enfin, chaque bulletin porte un QR code vérifiable en ligne, impossible à falsifier sans être repéré.
> Côté sécurité, chaque école est cloisonnée, les accès sont limités par rôle, et les inscriptions sont fermées en libre-service : on crée votre espace avec vous, c'est un gage de sérieux. »

### Les 5 phrases qui font la différence
1. **« Le calcul est le vrai calcul béninois »** — primaire/maternelle et secondaire n'ont pas les mêmes règles : la plateforme les gère séparément (compositions mensuelles et étapes pour le primaire ; interrogations, devoirs et coefficients pour le secondaire).
2. **« Un bulletin falsifié se repère au premier scan. »** — chaque bulletin est relié à un code de vérification aléatoire et au QR code. L'ancien accès par matricule séquentiel a été fermé.
3. **« Les parents n'ont rien à installer. »** — une page web qui s'ouvre sur n'importe quel téléphone, avec matricule + code PIN. C'est le canal que les parents consultent déjà.
4. **« Vos données restent vos données. »** — le contrat type stipule noir sur blanc que les données saisies par l'école restent sa propriété et lui sont restituées à la sortie (export CSV/SQL).
5. **« Chaque école est isolée techniquement. »** — une école ne peut jamais voir les données d'une autre ; c'est contrôlé par la base de données elle-même (règles de sécurité au niveau des lignes) et couvert par des tests automatisés.

### Les 3 réflexes à ne jamais rater
- ❌ **Ne jamais annoncer un prix** sans la grille tarifaire validée (Annexe 2 du contrat). Dire : *« Le tarif est annuel, selon la taille de l'école ; je vous transmets la grille officielle avec la proposition. »*
- ❌ **Ne jamais dire "déclaré APDP" ou "certifié"** si le récépissé n'est pas joint. Dire : *« le contrat prévoit la déclaration APDP et je vous fournis le récépissé en annexe dès qu'il est disponible. »*
- ✅ **Toujours conclure par une date** : démo personnalisée, ou signature. Ne jamais partir sans le prochain rendez-vous ni le nom de la personne qui décide.

---

## 2. COMPRENDRE LE PRODUIT EN 3 MINUTES

### Le problème
| Ce qui bloque aujourd'hui dans une école | Conséquence concrète |
|---|---|
| Notes au papier / Excel, fichiers multiples | Erreurs de report, recalculs interminables, aucun historique centralisé |
| Bulletins recopiés à la main | Heures perdues, ratures, contestations, cohérence difficile entre classes |
| Les parents ne voient rien en dehors des rencontres | Téléphones et visites fréquents, rumeurs, tension école↔familles |
| Présences et cahier de texte non tracés | Impossible de savoir qui a fait quoi, ni d'informer les parents des cours |
| Aucun moyen simple de vérifier un bulletin | Documents falsifiables, classements contestés |
| Outils étrangers pensés pour un autre système | Coefficients inadaptés, pas d'étapes, pas de compositions mensuelles |

### La solution
Une **plateforme web unique** (aucune installation, fonctionne sur ordinateur et téléphone) pour gérer **élèves, classes, matières, notes, présences, cahier de texte, bulletins** et donner **aux parents un espace de suivi** — avec une **preuve d'authenticité** des bulletins par QR code.

### Pour qui
- **Écoles privées, confessionnelles et laïques** (le produit cible la plateforme école) — primaire/maternelle et secondaire.
- **Promoteurs multi-établissements** : le premier niveau de la plateforme gère plusieurs écoles des mêmes interfaces (tableau de bord super-administrateur).

### Comment une école démarre (important à expliquer)
L'inscription en libre-service est **volontairement fermée** (le site affiche « Inscriptions fermées »). Chaque école est **créée et paramétrée par l'équipe de la plateforme** avec son administrateur. C'est un argument de fiabilité : *« ce n'est pas un site laissé aux robots ; votre espace est configuré avec vous. »*

---

## 3. COMMENT ÇA MARCHE — LE PARCOURS COMPLET

### Vue d'ensemble en 6 étapes
1. **Création de l'école** (équipe plateforme) → l'école reçoit son identifiant (abréviation unique, ex. `SLB`), son numéro, et un compte administrateur.
2. **Configuration par la direction** → classes + cycle (primaire/maternelle ou secondaire), matières avec coefficients, trimestre en cours, année scolaire.
3. **Inscription des élèves et des professeurs** → matricule généré automatiquement par école, liens classe/matière, comptes enseignants.
4. **Travail quotidien des enseignants** → appel (présences), saisie des notes, cahier de texte.
5. **Génération des bulletins** → depuis l'espace direction/enseignant, en PDF à l'en-tête de l'école, avec moyenne, rang, statistiques de classe et QR code.
6. **Suivi par les parents** → connexion mobile avec matricule + code PIN : notes, moyenne, rang, absences, cahier de texte, alertes matières < 10, historique des 3 trimestres, téléchargement du bulletin.

### 3.1 — Le super-administrateur (l'équipe de la plateforme)
- Crée les écoles, leurs comptes administrateurs et supervise l'ensemble.
- Peut **activer, restreindre ou suspendre** une école si nécessaire.
- Voit les statistiques d'usage des écoles via son tableau de bord.
- **Ce que ça apporte à l'école :** un interlocuteur qui connaît votre configuration, pas un service client anonyme.

### 3.2 — L'administrateur de l'école (la direction)
Menu de son espace :
| Écran | Ce qu'il fait |
|---|---|
| **Tableau de bord** | Vue d'ensemble : effectifs, classes, taux de réussite par classe, suivi du trimestre |
| **Classes** | Créer les classes, définir niveau, cycle, effectif max, ordre de promotion, nombre de compositions |
| **Matières** | Créer les matières, leur coefficient, leur type, les rattacher aux classes |
| **Élèves** | Ajouter/modifier les élèves, matricule, classe, téléphone du parent |
| **Professeurs** | Créer les comptes enseignants, affecter matières et classes |
| **Bulletins** | Générer et télécharger les bulletins PDF (par élève, avec QR) |
| **Présences** | Consulter l'historique des appels (présent / absent / retard) |
| **Cahiers de texte** | Consulter les leçons saisies par les enseignants |
| **Paramètres** | Trimestre en cours, année scolaire, informations de l'établissement |
| **Écoles** *(réservé au super-admin)* | Gestion multi-établissements : ajouter, restreindre, supprimer une école |

- **Points forts concrets :** un seul endroit pour tout ; les professeurs ne peuvent agir que dans leur périmètre (leur classe, leur matière) ; l'administrateur peut réinitialiser un mot de passe ou un PIN parent.

### 3.3 — L'enseignant
Menu de son espace :
| Écran | Ce qu'il fait |
|---|---|
| **Mes Classes** | Vue de ses classes et de ses élèves |
| **Saisie Notes** | Saisir les notes. **Primaire/maternelle :** compositions par période (ex. janvier, février…) et étapes (note CM + note CP sur 20). **Secondaire :** interrogations (3), devoir maison, devoirs (D1, D2) — la moyenne de la matière est calculée automatiquement. |
| **Cahier de Texte** | Enregistrer date, horaires, chapitre et résumé du cours. Modifiable **pendant 12 h** après création — au-delà, seule la direction peut corriger. |
| **Appel** | Faire l'appel de sa classe : présent / absent / retard, avec commentaire éventuel. |
| **Moyennes** | Voir les moyennes par matière et l'aperçu des classements. |
| **Bulletins** | Générer le bulletin PDF d'un élève de sa classe. |

- **Ce que ça change :** plus de double saisie ; le professeur fait son appel et ses notes en 2 minutes depuis son téléphone ; le calcul est instantané et uniforme pour toute l'école.
- **Sécurité :** un enseignant ne peut saisir des notes que dans les classes/matières qui lui sont affectées ; un enseignant ne peut jamais créer de comptes.

### 3.4 — Le parent
Connexion **mobile** avec **matricule de l'enfant + code PIN** (l'école est reconnue automatiquement à partir du matricule). Aucune application à installer.
Ce qu'il voit :
- **Notes par trimestre** et par matière, avec la moyenne de chaque matière (calcul adapté au cycle).
- **Moyenne générale pondérée** (coefficients des matières).
- **Rang et statistiques de classe** : effectif, meilleure moyenne, plus faible moyenne.
- **Alertes** : matières où la moyenne est inférieure à 10.
- **Absences / retards**.
- **Cahier de texte** de sa classe (les leçons du jour).
- **Historique annuel** sur les 3 trimestres.
- **Bulletin PDF** téléchargeable (celui qui porte le QR code de vérification).

### 3.5 — La vérification publique d'un bulletin (la fonction « anti-fraude »)
- Chaque bulletin PDF porte un **QR code** en pied de page.
- Le QR ouvre une page de vérification publique : `/verify/<code>/<trimestre>/<année>` (lien également affiché sur le bulletin).
- Le code est un **jeton aléatoire de 32 caractères hexadécimaux propre à chaque élève** — impossible à deviner ou à fabriquer.
- La page confirme l'identité et les résultats du bulletin correspondant à ce jeton, sans donner accès au reste.
- L'ancienne vérification par matricule séquentiel a été **désactivée** (elle exposait les bulletins sans compte).
- La page est limitée en débit (30 requêtes / 5 min) pour empêcher les abus.

---

## 4. LES FONCTIONNALITÉS, ET CE QU'ELLES RAPPORTENT À L'ÉCOLE

| Fonctionnalité réelle | Bénéfice à vendre |
|---|---|
| **Calculs automatiques par cycle** | Fini les erreurs Excel et les recalculs à la main ; chaque moyenne, totale et classement est fiable et identique partout |
| **Règles du système béninois** (compositions + étapes au primaire ; interros/DW/D1/D2 + coefficients au secondaire) | Ce n'est pas un outil générique ; il est fait pour vos classes et vos programmes |
| **Bulletins PDF à l'en-tête** (armoiries/République, ministère, nom de l'école, filigrane, infos élève, tableau notes/coef/appréciation, moyenne générale, rang, stats de classe, appréciation) | Des bulletins propres, prêts à imprimer/diffuser en quelques secondes, avec l'image de l'école |
| **Appréciations automatiques** (Excellent ≥ 18, Très Bien ≥ 16, Bien ≥ 14, Assez Bien ≥ 12, Passable ≥ 10, Insuffisant < 10) | Harmonisation du langage entre toutes les classes |
| **QR code de vérification à jeton aléatoire** | Un bulletin ne peut plus être falsifié sans être immédiatement repéré : crédibilité renforcée auprès des parents et des partenaires |
| **Espace parent mobile avec matricule + PIN** | Les parents suivent la scolarité sans appeler l'école ; moins de tensions, plus d'engagement |
| **Alertes matières < 10** | Repérage précoce des difficultés, avant le conseil de classe |
| **Cahier de texte numérique (verrou 12 h)** | Les parents savent ce qui a été vu ; les enseignants travaillent proprement sans saisie rétroactive hasardeuse |
| **Appel numérique (présent/absent/retard + commentaire)** | Traçabilité des absences, utile pour les conseils et la communication aux familles |
| **Matricule automatique par école (compteur dédié)** | Numérotation propre et sans doublon, sans gestion manuelle |
| **Tableau de bord direction** | Pilotage par classe et par trimestre ; on sait quelles classes progressent |
| **Multi-écoles natif** | Un promoteur gère plusieurs établissements avec la même plateforme, chaque école restant isolée |
| **Cloisonnement des données (multi-tenant)** | Chaque requête est filtrée par école ; les professeurs ne voient que leur périmètre ; un parent ne voit que son enfant |
| **Création par invitation** | Pas de robots ni de comptes pirates ; l'école est configurée avec un accompagnement humain |

---

## 5. POURQUOI C'EST MEILLEUR — LA COMPARAISON HONNÊTE

### Face au papier / Excel
- **Zéro report manuel** : la note saisie une fois est comptée partout.
- **Zéro erreur de calcul** : moyennes pondérées, coefficients, rang, stats de classe calculés par la plateforme.
- **Bulletins produits** en quelques secondes au lieu de plusieurs heures.
- **Historique** conservé (3 trimestres consultables par le parent).
- **Séparation primaire / secondaire** réglée nativement.

### Face aux logiciels classiques lourds
- **Rien à installer**, pas de serveur dans l'école : une adresse web suffit.
- **Mise à jour automatique** : tout le monde utilise toujours la même version.
- **Pensé mobile** : les parents y accèdent depuis leur téléphone.
- **Mise en place accompagnée** : l'école n'est pas livrée seule devant un manuel.

### Face à WhatsApp / les SMS
- **Preuve d'authenticité** : un bulletin WhatsApp est modifiable ; un bulletin plateforme est scanné par QR et vérifié.
- **Accès structuré** : notes, absences, cours, historique sont organisés par élève et par période — pas dans un fil de discussion.
- **Données personnelles protégées** : pas de bulletin d'élève qui circule dans un groupe.

### Les 5 différenciateurs à marteler
1. **Le vrai système de calcul béninois** (étapes et compositions mensuelles au primaire ; coefficients et devoirs au secondaire).
2. **La preuve QR inviolable** (jeton aléatoire ; ancien accès par matricule supprimé).
3. **L'espace parent sans installation** (matricule + PIN, mobile-first).
4. **La sécurité multi-écoles par conception** (isolation au niveau de la base, rôles, tests automatisés).
5. **La propriété des données rendue à l'école** (clause contractuelle de restitution, export CSV/SQL).

---

## 6. SÉCURITÉ ET CONFORMITÉ — CE QUE VOUS POUVEZ AFFIRMER

### ✅ Ce qui est vrai et vérifiable (à dire sereinement)
| Sujet | Ce que la plateforme fait réellement |
|---|---|
| **Cloisonnement entre écoles** | Chaque donnée est rattachée à une école ; les règles de sécurité de la base de données (RLS) empêchent tout accès croisé ; chaque requête API est filtrée par l'école de l'utilisateur |
| **Accès par rôle** | 4 rôles : super-administrateur, administrateur, enseignant, parent. Chacun ne voit que ce qui le concerne (un parent uniquement son enfant ; un enseignant uniquement ses classes/matières) |
| **Mots de passe & PIN** | Jamais stockés en clair : hachés/chiffrés côté serveur (mot de passe staff géré par Supabase Auth ; PIN parent haché avec bcrypt) |
| **Vérification côté serveur** | Les API vérifient le jeton de session auprès de Supabase à chaque requête ; un utilisateur suspendu ou un rôle inconnu est refusé |
| **Limitation des abus** | Limitation de débit sur la connexion, la récupération de mot de passe, la vérification de bulletin et les infos école (compteurs partagés Upstash Redis ou, à défaut, Supabase en production) |
| **Inscription fermée** | Auto-inscription désactivée par défaut : les écoles sont créées par l'administration de la plateforme |
| **Bulletins** | QR code avec jeton aléatoire de 32 caractères ; vérification par fonction dédiée, sans exposer les autres données ; ancienne route par matricule supprimée |
| **En-têtes de sécurité** | HSTS, Content-Security-Policy, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy |
| **Validation des données** | Toutes les entrées API sont validées (schémas stricts, types, tailles, identifiants) |
| **Tests** | Suite de tests automatisés (sécurité API, schéma de base, isolation entre établissements, permissions, arithmétique) exécutée à chaque évolution |
| **Protection lors des suppressions** | Suppression d'une école/entité avec procédure de nettoyage et de retour arrière (rollback) en cas d'échec |
| **Hébergement** | Supabase (base + authentification) et Vercel (site + API), communications chiffrées HTTPS/TLS |

### 🟡 Ce qui est prévu par les documents juridiques mais à NE PAS surpromettre
- **Déclaration APDP** : le contrat type prévoit que l'éditeur a déclaré (ou déclare) le traitement et que le récépissé est joint en **Annexe 4**. **Tant que le numéro de récépissé n'est pas rempli, dire :** *« le contrat prévoit la déclaration APDP ; le récépissé vous sera fourni en annexe »* — ne jamais dire « agréé » ou « certifié APDP ».
- **Rétention des données** : les durées (dossier élève, journaux techniques) sont des champs à compléter dans la politique de confidentialité. Ne pas citer de durée.
- **Sauvegardes** : le contrat s'engage à des sauvegardes régulières ; la fréquence dépend de l'offre Supabase — la faire confirmer avant de donner un chiffre.
- **SLA** : le contrat parle de disponibilité « dans la mesure de ses moyens techniques » (pas de 99,9 % garanti). Ne pas promettre une disponibilité chiffrée.
- **Support** : le canal et les horaires sont à préciser (le contrat type cite WhatsApp / téléphone / email pendant les heures ouvrables).
- **Pays d'hébergement** : Supabase et Vercel hébergent hors du Bénin ; la région exacte est à compléter dans les mentions. Le dire honnêtement et rappeler que le transfert est encadré par la déclaration APDP.
- **Audit de sécurité indépendant** : mentionné dans le modèle de politique de confidentialité. **Ne pas l'affirmer s'il n'a pas été réalisé.** À la place, parler de la suite de tests automatisés.

### 🟢 La conformité juridique, en langage clair (rassurer le chef d'établissement)
- **L'école est la responsable de traitement** de ses données d'élèves, de parents et de personnel ; **l'éditeur est sous-traitant** : il n'utilise les données que sur instruction de l'école.
- **Les données de l'école restent la propriété de l'école** ; en fin de contrat, restitution dans un format structuré (CSV/SQL) et suppression des copies sous 30 jours.
- **Violation de données** : l'éditeur doit notifier l'école **sous 48 heures**.
- **Cadre légal** : Livre 5 du Code du numérique du Bénin (loi n° 2017-20 du 20 avril 2018, modifiée par la loi n° 2020-35 du 6 janvier 2021), sous l'autorité de l'**APDP**.
- **Aucune donnée sensible** (santé, religion, origine, biométrie) n'est collectée.
- **Droits des parents** : accès, rectification, opposition, suppression — l'école est le premier point de contact, l'éditeur fournit les moyens techniques.
- **Confidentialité** : engagement de confidentialité pendant le contrat + 3 ans après.

---

## 7. DÉMONSTRATION GUIDÉE — LE PARCOURS EN 8 ÉTAPES

> 🟡 Remplir avant le rendez-vous : **URL de démonstration** `[URL]`, **compte école de démo** `[email / mot de passe]`, **compte parent de démo** `[matricule / PIN]`. Vérifier que le site répond (`/api/health` → `{"status":"online"}`).
> 💡 Toujours montrer d'abord **le parent** (effet « waouh » immédiat), puis l'enseignant, puis la direction.

| # | Écran | Ce que vous montrez | La phrase à dire |
|---|---|---|---|
| 1 | **Connexion parent** (téléphone) | Saisir le matricule → l'école est reconnue automatiquement ; saisir le PIN | « Voilà ce que voit un parent, sans rien installer, avec seulement le matricule et un code. » |
| 2 | **Espace parent** | Moyenne générale, rang, notes par matière, alertes < 10, absences, cahier de texte, historique 3 trimestres | « En 10 secondes, le parent sait tout. Plus besoin d'appeler l'école. » |
| 3 | **Téléchargement du bulletin PDF** | Ouvrir le PDF : en-tête école, tableau, moyenne, rang, appréciations, **QR code** | « Le bulletin est prêt en un clic, à votre en-tête. » |
| 4 | **Scan du QR code** | Ouvrir le lien de vérification → la page confirme l'authenticité | « Scannez n'importe quel bulletin : s'il est faux, la page ne le reconnaît pas. » |
| 5 | **Espace enseignant** | Saisie des notes (montrer primaire vs secondaire), appel, cahier de texte | « Le professeur fait l'appel et saisit ses notes en 2 minutes ; le calcul suit le vrai système béninois. » |
| 6 | **Tableau de bord direction** | Taux de réussite par classe, effectifs, configuration du trimestre | « La direction pilote l'école sur un écran. » |
| 7 | **Gestion des classes / matières / élèves** | Créer une classe, une matière avec coefficient, un élève (matricule auto) | « Tout se paramètre sans compétence technique. » |
| 8 | **Cloisonnement** (preuve de sérieux) | Montrer qu'une autre école n'est pas visible ; mentionner les tests automatisés | « Chaque école est isolée au niveau de la base de données. » |

> ⚠️ En cas de coupure réseau, la plateforme affiche un bandeau « Mode hors-ligne » ; les données ne se synchronisent qu'au retour de la connexion. Ne promettez pas un fonctionnement hors ligne.

---

## 8. FOIRE AUX OBJECTIONS — RÉPONSES PRÊTES À L'EMPLOI

| Objection du chef d'établissement | Ce que vous répondez |
|---|---|
| **« On n'est pas connectés, le réseau est mauvais. »** | « La plateforme est légère et pensée pour le mobile ; un bandeau prévient en cas de coupure et les données se synchronisent au retour de la connexion. Les enseignants saisissent dès que le réseau est disponible. » |
| **« Mes enseignants ne sont pas à l'aise avec l'informatique. »** | « L'interface est simple et mobile : un enseignant fait son appel et ses notes depuis son téléphone. Et lors de la mise en place, votre équipe est formée et accompagnée par la plateforme. » |
| **« Les parents ne vont pas l'utiliser. »** | « C'est justement pour eux que la connexion est au plus simple : matricule + code PIN, aucune application. C'est le même téléphone avec lequel ils consultent déjà WhatsApp. » |
| **« C'est trop cher. »** | « Le paiement est annuel, à la rentrée, et peut se faire par Mobile Money, virement ou espèces contre reçu. Je vous remets la grille officielle selon la taille de votre école. » *(Ne jamais improviser de montant.)* |
| **« On a déjà Excel. »** | « Excel ne calcule pas vos moyennes pondérées par cycle, ne génère pas vos bulletins à l'en-tête, ne donne pas d'accès aux parents et ne prouve pas qu'un bulletin est authentique. Ici, tout est fait en un clic. » |
| **« Et si vous fermez, on perd tout ? »** | « Contractuellement, vos données restent les vôtres. À la fin du contrat, elles vous sont restituées dans un format structuré exportable et les copies sont supprimées sous 30 jours. » |
| **« Qui peut voir nos notes ? »** | « Chaque école est cloisonnée au niveau de la base de données. Votre administration et vos enseignants voient uniquement votre école ; un parent uniquement son enfant. Une autre école ne peut jamais accéder à vos données. » |
| **« Vous êtes déclarés à l'APDP ? »** | « Le contrat prévoit expressément la déclaration APDP de l'éditeur et la fourniture du récépissé en annexe. L'école reste responsable de ses données ; nous vous accompagnons dans vos formalités. » *(Ne dites pas "certifié" ; faites confirmer le récépissé par l'éditeur avant le rendez-vous.)* |
| **« Un bulletin sur le web, c'est falsifiable. »** | « Chaque bulletin porte un QR code basé sur un code aléatoire propre à l'élève. La vérification en ligne confirme l'original. L'ancien accès par matricule a été fermé pour justement empêcher la consultation sauvage. » |
| **« On a peur des pannes. »** | « Le contrat prévoit une continuité de service dans la mesure des moyens techniques, avec sauvegardes. En cas d'incident de sécurité affectant vos données, nous vous notifions sous 48 heures. » |
| **« On a plusieurs établissements. »** | « La plateforme gère plusieurs écoles nativement, chacune isolée, avec un tableau de bord central pour le promoteur. » |
| **« Les enseignants vont tout modifier à la dernière minute. »** | « Le cahier de texte n'est modifiable par l'enseignant que pendant 12 h ; au-delà, seule la direction peut corriger. Les notes restent maîtrisées par le périmètre de chaque enseignant. » |
| **« Pourquoi le site dit "Inscriptions fermées" ? »** | « C'est un choix de sécurité : on n'ouvre pas la création d'écoles à n'importe qui. Votre espace est créé et configuré avec l'équipe, c'est un gage de sérieux. » |
| **« L'import de nos élèves va être long. »** | « L'ajout des élèves se fait dans l'interface d'administration, avec matricule automatique. L'accompagnement à la mise en route fait partie du périmètre prévu au contrat — on organise ensemble la reprise des listes. » *(Ne pas promettre un import Excel automatique s'il n'est pas confirmé par l'éditeur.)* |
| **« Et les SMS aux parents ? »** | « Aujourd'hui le parent reçoit les alertes dans son espace en ligne. Des notifications SMS/WhatsApp peuvent être étudiées comme extension — je ne vous promets rien que je n'ai pas vérifié. » *(Ne pas vendre une fonction SMS comme existante.)* |

---

## 9. GARDE-FOUS — CE QU'IL NE FAUT JAMAIS DIRE

| ❌ À ne jamais dire | ✅ À dire à la place |
|---|---|
| « C'est certifié / agréé APDP » | « Le contrat prévoit la déclaration APDP ; le récépissé est fourni en annexe » |
| « 99,9 % de disponibilité garanti » | « Le contrat prévoit la disponibilité dans la mesure des moyens techniques, avec sauvegardes » |
| « Le tarif est de X FCFA » | « La grille est annuelle selon la taille de l'école ; je vous transmets la grille officielle » |
| « Import Excel automatique » | « Ajout dans l'interface + accompagnement à la mise en route » |
| « Notifications SMS automatiques » | « Alertes dans l'espace parent ; SMS = extension à étudier » |
| « Audit de sécurité indépendant réalisé » | « Tests automatisés de sécurité et d'isolation à chaque évolution » |
| « Les données sont au Bénin » | « Hébergées par Supabase et Vercel, communications chiffrées ; le transfert est encadré par la déclaration APDP » |
| « C'est gratuit » | Ne rien dire sur le prix sans la grille ; parler de valeur et d'accompagnement |
| « Tous les logiciels sont nuls à côté » | Rester factuel : comparer sur le calcul par cycle, le QR, le mobile, l'isolation |

---

## 10. APRÈS LE « OUI » — PROCESSUS DE SIGNATURE ET MISE EN ROUTE

### Le contrat (modèle type)
- **Durée :** 1 an, renouvelable tacitement par périodes d'un an ; dénonciation avec préavis de **30 jours** avant l'échéance.
- **Prix :** annuel selon la grille (paliers indicatifs : moins de 300 élèves / 300–800 / 800 et plus, minimum de facturation). **Grille à remplir par l'éditeur (Annexe 2).**
- **Facturation :** annuelle, à la rentrée scolaire (septembre–octobre).
- **Paiement :** Mobile Money, virement bancaire ou espèces contre reçu.
- **Retard :** au-delà de 60 jours, suspension possible après mise en demeure restée sans effet 15 jours ; **les données sont conservées pendant toute la suspension**.
- **Engagements de l'éditeur :** disponibilité, sécurité (TLS, mots de passe/PIN chiffrés, contrôle par rôle, isolation entre écoles, limitation des tentatives, sauvegardes), support technique, correction rapide des anomalies de sécurité, **jamais d'exploitation commerciale des données**.
- **Engagements de l'école :** désigner un administrateur, saisir des données exactes, créer des comptes uniquement pour des personnes habilitées, désactiver les départs, informer les parents du traitement de leurs données.
- **Données :** école = responsable de traitement ; éditeur = sous-traitant ; propriété de l'école ; restitution CSV/SQL ; suppression sous 30 jours ; notification d'incident sous 48 h.
- **Résiliation :** manquement grave non réparé sous 30 jours après mise en demeure ; restitution et suppression des données.
- **Droit applicable :** droit béninois, règlement amiable puis tribunaux compétents.

### Les 4 annexes à avoir en main
1. **Annexe 1 — Périmètre fonctionnel et niveaux de service** 🟡 *(à fournir par l'éditeur)*
2. **Annexe 2 — Grille tarifaire en vigueur** 🟡 *(à fournir par l'éditeur)*
3. **Annexe 3 — Politique de confidentialité publiée** *(modèle à finaliser : nom commercial, coordonnées, durées, région d'hébergement)*
4. **Annexe 4 — Récépissé de déclaration APDP** 🟡 *(à joindre dès obtention)*

### La mise en route (onboarding) — 7 étapes à annoncer
1. Signature du contrat + annexes.
2. Création de l'école et du compte administrateur par l'équipe plateforme.
3. Configuration : classes, cycles, matières et coefficients, trimestre et année scolaire.
4. Création des comptes enseignants et affectation matières/classes.
5. Ajout des élèves (matricule automatique) et génération des PIN parents.
6. Prise en main avec l'administrateur et les enseignants (jeu blanc sur une classe).
7. Génération des premiers bulletins et communication aux parents (modèle de message à fournir aux écoles).

---

## 11. CHECK-LIST DU RENDEZ-VOUS

### Avant
- [ ] Vérifier que le site répond (page d'accueil + `/api/health`).
- [ ] Récupérer auprès de l'éditeur : **URL**, **compte démo école**, **compte démo parent**, **grille tarifaire**, **numéro de récépissé APDP (si obtenu)**, **canal de support confirmé**.
- [ ] Connaître le nombre approximatif d'élèves de l'école (pour situer la grille).
- [ ] Préparer la démo sur téléphone ET sur ordinateur.

### Pendant
- [ ] Découverte : comment l'école gère les notes aujourd'hui ? qui fait les bulletins ? combien de temps par trimestre ? combien de classes ?
- [ ] Pitch 2 minutes → démo (parent d'abord, QR ensuite).
- [ ] Reformuler les douleurs avec les mots du directeur (« donc aujourd'hui vous perdez X heures… »).
- [ ] Traiter les objections avec le tableau du § 8 — sans jamais promettre un chiffre non validé.
- [ ] Rappeler les 3 preuves : vrai calcul béninois · QR inviolable · données propriété de l'école.
- [ ] Conclure : fixer la date de la proposition chiffrée ou de la signature.

### Après
- [ ] Envoyer sous 24 h : récapitulatif + grille tarifaire + contrat type + politique de confidentialité.
- [ ] Planifier la démo personnalisée ou la revue de contrat.
- [ ] Tracer l'étape suivante (qui signe, quand, quelles annexes manquent).

---

## 12. FOIRE AUX QUESTIONS TECHNIQUES (POUR LE DIRECTEUR QUI VEUT DES DÉTAILS)

**Q. Où sont stockées les données ?**
R. Base de données et authentification chez Supabase, site et API chez Vercel ; toutes les communications sont chiffrées (HTTPS/TLS). La région exacte d'hébergement est précisée dans les documents légaux à finaliser.

**Q. Que se passe-t-il si un enseignant quitte l'école ?**
R. L'administrateur désactive ou supprime son compte depuis son espace ; ses accès tombent immédiatement.

**Q. Un parent peut-il voir les notes d'un autre enfant ?**
R. Non. Chaque parent est lié à son enfant ; les règles de la base de données n'autorisent que son propre dossier.

**Q. Comment est calculée la moyenne au primaire ?**
R. Les compositions sont moyennées par période ; les étapes additionnent note CM + note CP (plafonné à 20). La moyenne d'une matière regroupe ces évaluations selon la règle du cycle, puis la moyenne générale est pondérée par les coefficients.

**Q. Et au secondaire ?**
R. La moyenne d'une matière combine la moyenne des interrogations (et du devoir maison s'il existe) avec les devoirs D1 et D2 ; la moyenne générale est pondérée par les coefficients des matières.

**Q. Comment le rang est-il calculé ?**
R. La plateforme calcule la moyenne générale pondérée de chaque élève de la classe pour la période, puis classe les élèves ; le rang, l'effectif, la meilleure et la plus faible moyenne sont affichés au parent et sur le bulletin.

**Q. Peut-on corriger une note ?**
R. Oui : l'enseignant modifie la saisie pour sa classe/matière ; les moyennes, le rang et le bulletin se recalculent. Le cahier de texte, lui, n'est modifiable par l'enseignant que 12 h après création ; au-delà, la direction peut corriger.

**Q. Les notes sont-elles sauvegardées instantanément ?**
R. Oui, chaque validation enregistre en base ; l'interface confirme l'enregistrement.

**Q. Comment se passe la création des comptes parents ?**
R. L'administration crée l'élève et le parent reçoit un matricule + un code PIN pour se connecter. Le PIN peut être réinitialisé par l'administration.

**Q. Comment prouver qu'un bulletin est faux ?**
R. Le QR code pointe vers un code aléatoire propre à l'élève. Un bulletin retouché ou inventé ne correspond à aucun enregistrement vérifiable ; la page de vérification confirme ou ne reconnaît pas le document.

**Q. La plateforme est-elle prête pour plusieurs écoles d'un même promoteur ?**
R. Oui : chaque école a son identifiant propre, ses classes, ses matières et ses utilisateurs, avec un tableau de bord super-administrateur pour piloter l'ensemble.

**Q. Peut-on travailler sur téléphone ?**
R. Oui, l'interface est responsive : l'enseignant fait l'appel et saisit les notes sur son téléphone ; l'espace parent est conçu pour le mobile.

---

## 13. ANNEXE — INFORMATIONS À COMPLÉTER PAR L'ÉDITEUR AVANT PROSPECTION

| Élément | État | Où l'obtenir |
|---|---|---|
| Nom commercial de la plateforme | 🟡 À compléter | Documents légaux (mentions légales, contrat) |
| URL publique | 🟡 À compléter | Éditeur |
| Compte de démonstration école (email / mot de passe) | 🟡 À compléter | Éditeur |
| Compte de démonstration parent (matricule / PIN) | 🟡 À compléter | Éditeur |
| Grille tarifaire (Annexe 2) | 🟡 À compléter | Éditeur |
| Périmètre fonctionnel & niveaux de service (Annexe 1) | 🟡 À compléter | Éditeur |
| Récépissé APDP (Annexe 4) | 🟡 À joindre | Éditeur |
| Région d'hébergement Supabase | 🟡 À compléter | Éditeur / console Supabase |
| Durées de conservation (politique de confidentialité) | 🟡 À compléter | Éditeur |
| Canal et horaires de support | 🟡 À confirmer | Éditeur |
| Coordonnées école pour la politique de confidentialité | 🟡 À compléter | Éditeur |

---

*Ce guide reflète l'état du produit et des documents juridiques à sa date de rédaction. Toute évolution fonctionnelle, tarifaire ou réglementaire doit être reportée ici avant diffusion terrain.*
