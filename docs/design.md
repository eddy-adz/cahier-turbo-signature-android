# Design de Cahier Turbo

La page de bienvenue et l'appli partagent le même style : les couleurs peintes des tap-taps, en grands aplats.

- **Un onglet, une couleur** : Mon cours = mangue, Réviser = lagon, Cahiers = hibiscus. Ce qu'on lit ou écrit est sur une feuille claire. Aubergine = texte, menu et bouton principal.
- **Le déclencheur** : le bouton rond « Photo » est la vedette. Rien d'autre n'a cette forme.
- **Lettres qui s'étirent** : police Anybody (axe de largeur), pour les titres, les cartes et la note du quiz. Texte courant : Atkinson Hyperlegible. Page de cahier : Playwrite France.
- **Mouvement** : il répond à un geste (retourner une carte, la ranger, ouvrir un onglet). Coupé si le téléphone demande moins de mouvement.
- **Lancement** : l'icône devient le bouton Photo, se déclenche et s'ouvre sur l'appli. Environ 1 seconde, une fois par ouverture. Le code est au début de `public/app.html`.
- **Icônes** : seulement dans le menu et pour les outils. `data-ic="nom"`, dessins Lucide dans `app.css`. Pas d'emoji.
- **Couleurs** : en haut de `public/app.css`, par rôle. Le thème sombre ne change que les rôles.
- **Mots** : phrases courtes, on dit ce que fait le bouton. Pas de faux chiffres ni de faux avis.
- **Accès** : boutons de 44 px minimum, contraste 4,5:1.
- **Icône** : le bouton Photo avec « CT », sur fond mangue. L'icône, l'aperçu des liens et les affiches reprennent la même scène.
- **Pages à part** : confidentialité, « page introuvable » et erreur du serveur (ces deux-là sont dans le projet Lovable : `src/routes/__root.tsx` et `src/lib/error-page.ts`).
