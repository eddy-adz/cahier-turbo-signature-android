# Design de Cahier Turbo

L'idée : un vrai cahier. Le jour, une page blanche réglée. La nuit, le tableau noir de la classe.

- **Pas de boîtes.** Le contenu est posé sur la page. Un trait fin sépare deux parties. Les lignes de cahier servent là où on écrit : la fiche et les champs de texte.
- **Rouge = le stylo du prof.** Notes, corrections, temps qui reste, erreurs. Jamais pour décorer.
- **Surligneur = où on est, et ce qu'il faut retenir.** Onglet actif, mots importants de la fiche.
- **Un seul bouton plein par écran.** Les autres sont au trait.
- **Icônes** : seulement pour repérer un geste (photo, écouter, supprimer...) et dans le menu du bas. `data-ic="nom"`, dessins Lucide dans `app.css`. Pas d'emoji.
- **Coins** : 4 px partout. Pas d'ombre, sauf la pile de cartes.
- **Titres** : Bricolage Grotesque 800, hébergée sur le site. Le reste utilise la police du téléphone.
- **Couleurs** : en haut de `public/app.css`, par rôle. Le thème sombre ne change que les rôles.
- **Mots** : phrases courtes, on dit ce que fait le bouton (« Faire ma fiche »). Pas de « révolutionnaire », « intelligent », ni de point d'exclamation.
- **Accès** : boutons de 44 px minimum, contraste 4,5:1, animations coupées si le téléphone le demande.
