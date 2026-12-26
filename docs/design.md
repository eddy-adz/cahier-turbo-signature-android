# Design de Cahier Turbo

L'idée : un vrai cahier. Papier quadrillé, marge rouge, surligneur jaune, encre bleue.

- **Couleurs** : tout est en haut de `public/app.css`, en trois niveaux (couleurs de base, rôles, composants). Dans les règles, utiliser un rôle (`var(--surface)`, `var(--action)`...), pas une couleur en dur. Le thème sombre ne change que les rôles.
- **Titres** : Bricolage Grotesque 800 (17 Ko, hébergée sur le site). Le reste utilise la police du téléphone, pour rester léger.
- **Icônes** : `data-ic="nom"` sur l'élément. Le dessin (Lucide) est dans `app.css`. Un bouton sans texte a toujours un `ariaLabel`.
- **Boutons** : 44 px de haut minimum. Une seule action principale (`.primary`) par bloc.
- **Navigation** : en bas sur téléphone, en haut à partir de 700 px.
- **Animations** : 0,15 à 0,24 s, coupées si le téléphone demande moins de mouvement.
