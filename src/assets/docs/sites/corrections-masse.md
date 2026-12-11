# Corrections en masse des sites

Corrigez directement les données des sites dans un grand tableau. Vos corrections partent par **lot** vers un cadre : elles ne sont écrites dans la base **qu'après sa validation**.

Adresse : [/site/mass_update](/site/mass_update)

## 1. Charger le tableau

- Par défaut, le tableau affiche **vos** sites (votre code dans **Responsable**). Videz ce champ pour voir tous les sites, ou choisissez un **Département**, puis cliquez sur **Charger**.
- **Type de site** et **Rechercher** filtrent le tableau tout de suite, sans recharger.
- Un site a une ligne par acte MFU.

## 2. Corriger

- Les colonnes modifiables ont un petit crayon. **Cliquez sur une cellule**, saisissez la valeur, puis **Entrée** (ou **Échap** pour annuler).
- **Insee** : une fenêtre s'ouvre pour choisir les communes du site.
- Une cellule modifiée devient **jaune**. Survolez-la pour voir la valeur en base ; la flèche ↶ remet la valeur d'origine.
- Une cellule **grise** n'est pas modifiable ici (par exemple le milieu principal d'un site qui en a plusieurs).
- Une cellule **bleue** avec un sablier a déjà une correction en attente de validation.

## 3. Envoyer

- **Enregistrer le brouillon** : garde votre travail sans l'envoyer. Vous le retrouvez à votre prochaine visite.
- **Envoyer pour validation** : transmet le lot au cadre. Il n'est alors plus modifiable. Ajoutez un commentaire si besoin.
- Si une valeur est refusée, **rien n'est enregistré** : la cellule passe en **rouge** avec l'explication. Corrigez-la et renvoyez.

## 4. Suivre ses envois

L'onglet **Mes envois** liste vos lots et le sort de chaque correction : *appliquée*, *refusée* (avec le motif), *en conflit* (la base a changé entre-temps : reproposez si besoin)… Un lot peut être retiré tant que rien n'a été décidé.

## 5. Valider (cadres)

L'onglet **À valider** présente les lots soumis, avec pour chaque correction l'avant → après et la valeur actuelle en base. Cochez **valider** ou **refuser** (avec un motif), ou utilisez **Tout valider** / **Tout refuser**. Les corrections validées sont écrites aussitôt. On ne valide pas ses propres lots.

L'onglet **Mes validations** garde la trace des lots sur lesquels vous avez décidé.

## Bon à savoir

- **Cases grises** : la colonne est modifiable, mais pas sur cette ligne. C'est le cas des colonnes d'acte d'un site sans acte MFU, et du milieu principal d'un site qui a plusieurs milieux (à modifier dans la fiche du site).
- **Colonnes sans crayon** : elles sont calculées. L'icône ⓘ de l'en-tête dit d'où elles viennent. Le **département** se déduit des communes (modifiez **Insee**) ; la **surface acte** est la somme des parcelles de l'acte.
- **Fin de site / Fin d'acte** : un site n'a pas de date de fin propre. La fin de site est déduite des fins de ses actes MFU : pour la changer, modifiez **Fin acte**.

## Cas particulier : transférer un site vers les projets MFU

Dans la colonne **Typ Site** d'un **Autre site**, choisissez **Vers projet MFU**. À la validation, un projet MFU est créé et le site est **supprimé**, ou **invalidé** s'il a un historique d'actions. Ce n'est possible que pour un site sans acte, sans travaux, sans plan de gestion et sans géométrie. Une fois la correction appliquée, un bouton **Projet MFU n° …** ouvre la fiche du nouveau projet.
