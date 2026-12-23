# Administration

## Établissements

Le super-administrateur crée les établissements et leur premier compte administrateur depuis l’onglet Écoles. Les inscriptions publiques sont fermées. Le compte initial de super-administration doit être provisionné par un opérateur habilité dans Supabase, jamais par une inscription publique ou une modification dans le navigateur.

La restriction d’un établissement suspend ses accès métier, y compris les sessions déjà ouvertes. L’accès est rétabli à son échéance ou par une réactivation explicite.

La suppression d’un établissement efface ses données et comptes associés dans une transaction. Une sauvegarde restaurable et une confirmation du responsable de l’établissement sont requises avant cette opération. Il n’existe pas de script de remise à zéro à exécuter manuellement.

## Comptes

L’administrateur crée les élèves et enseignants de son établissement. Les classes et matières d’un enseignant définissent ses droits d’écriture ; une liste vide ne lui donne aucun droit pédagogique.

Les identifiants temporaires sont communiqués au responsable du compte par un canal approprié. Ils ne doivent pas être copiés dans des tickets publics, journaux ou documents partagés. La réinitialisation d’un compte se fait depuis son action dédiée. La suppression d’un élève ou enseignant passe par le serveur pour traiter également le compte d’authentification.

Un administrateur ayant perdu son mot de passe utilise « Mot de passe oublié ». La délivrance des emails et les URL de retour doivent être configurées dans Supabase Auth.

## Année, notes et bulletins

Configurer l’année scolaire et le trimestre avant la saisie. Choisir la bonne classe, matière et composition avant d’enregistrer. Une note de zéro est une note réelle ; un champ vide est une évaluation non renseignée.

Les bulletins utilisent les règles définies dans `database/schema.sql` et `frontend/src/utils/GradeCalculator.js`. Toute modification des règles doit être validée pédagogiquement et accompagnée de tests comparant leurs résultats.

Un QR code est une référence publique de consultation : toute personne qui le possède peut consulter les informations résumées du bulletin. Éviter sa diffusion publique et appliquer la politique de confidentialité de l’établissement. La vérification consulte les résultats actuels de la base ; elle n’est pas une archive immuable du document imprimé.
