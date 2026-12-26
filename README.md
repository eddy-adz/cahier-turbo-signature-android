# cahier-turbo-signature-android

Version 2 de Cahier Turbo.

- `android/` : l'application Android (TWA) qui ouvre https://cahier-turbo.lovable.app
- `public/` : les pages web modifiées pour la v2. Le site complet (serveur, icônes, `vendor/`) reste dans Lovable.
- `tests/` : essais dans un navigateur, avec une IA simulée (`node tests/plus.e2e.js`, Playwright nécessaire).

## Construire l'application

Il faut Gradle 8, Java 17 ou plus et le SDK Android 36 (`ANDROID_HOME`). La clé de signature n'est pas dans ce dépôt : on la donne au moment de construire.

```sh
export CT_KEYSTORE=/chemin/vers/signing.keystore
read -rs CT_KEY_PASSWORD && export CT_KEY_PASSWORD
cd android && gradle bundlePlayRelease assembleDirectRelease
```

- `bundlePlayRelease` : le `.aab` du Play Store, sans paiement externe affiché.
- `assembleDirectRelease` : l'`.apk` à envoyer directement.

Augmente `versionCode` dans `android/app/build.gradle` avant chaque envoi sur le Play Store.
