# ProPlanning

Front Angular de gestion des plannings. Le backend est un projet séparé, relié par l'API REST décrite dans [docs/api.md](docs/api.md).

## Lancer

Node.js 24 est requis.

```bash
npm install
npm start          # http://localhost:4200, backend simulé dans le navigateur
npm run start:api  # vrai backend attendu sur http://localhost:8080 (voir proxy.conf.json)
npm test
npm run build      # production : appelle /api, sans aucun code simulé
```

Comptes de démonstration (`npm start`), mot de passe `demo` : `responsable@demo.fr`, `camille@demo.fr`.

## Organisation

- `src/app/core` : modèles, client API, session, dates
- `src/app/pages` : une page par fichier
- `src/app/ui` : composants partagés, dont le planning jour / semaine / mois
- `src/app/mock` : backend simulé, chargé seulement en développement
# ProPlanning FrontEnd
