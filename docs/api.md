# Contrat d'API

Contrat attendu par le front (`src/app/core/api.ts`). Les types JSON sont dans `src/app/core/models.ts` ; `src/app/mock/mock-server.ts` est une implémentation de référence des règles.

## Conventions

- Préfixe `/api`, JSON, en-tête `Authorization: Bearer <token>` sauf pour `/auth/*`.
- Dates `AAAA-MM-JJ`, heures `HH:mm`, en heure locale du site. Si `endTime` est avant `startTime`, le créneau finit le lendemain.
- Erreurs : statut HTTP et `{ "message": "texte affiché à l'utilisateur" }`. 400 invalide, 401 session, 403 droit, 404 introuvable, 409 conflit. Un 401 déconnecte l'utilisateur.
- L'entreprise se déduit du token, jamais d'un paramètre. Une ressource d'une autre entreprise répond 404.

## Routes

R = responsable, S = salarié.

| Méthode et route | Accès | Corps | Réponse |
| --- | --- | --- | --- |
| POST `/auth/login` | public | `{email, password}` | `AuthResponse` |
| POST `/auth/register` | public | `Registration` | `AuthResponse` (crée l'entreprise et son responsable) |
| GET, POST `/employees` ; PUT, DELETE `/employees/:id` | R | `Employee` sans `id` ni `archived` | `Employee` |
| GET, POST `/employee-types` ; PUT, DELETE `/employee-types/:id` | R | `{name}` | `EmployeeType` |
| GET `/sites` | R, S | | `Site[]` |
| POST `/sites` ; PUT, DELETE `/sites/:id` | R | `Site` sans `id` ni `archived` | `Site` |
| GET `/shifts?from&to&employeeId&siteId` | R, S | | `Shift[]`, bornes incluses |
| POST `/shifts` ; PUT, DELETE `/shifts/:id` | R | `Shift` sans `id` | `Shift` |
| GET `/missions` | R, S | | `Mission[]` |
| POST `/missions` | R | `MissionDraft` | `Mission` |
| POST `/missions/:id/response` | S | `{available}` | `Mission` |
| POST `/missions/:id/confirm` | R | `{employeeIds}` | `Mission` |
| POST `/missions/:id/close` | R | `{}` | `Mission` |
| GET `/mail-templates` ; PUT `/mail-templates/:key` | R | `MailTemplate` | `MailTemplate` |
| GET `/mail-log` | R | | `MailLogEntry[]`, 50 derniers, récents d'abord |

## Règles métier

- Un salarié ne peut pas avoir deux créneaux qui se chevauchent (409), confirmation de mission comprise.
- Un salarié ne lit que ses créneaux, et seulement sa propre proposition dans une mission.
- DELETE salarié ou site : archivage (`archived: true`), les GET les renvoient toujours pour afficher l'historique.
  - Salarié : accès retiré, créneaux à partir d'aujourd'hui supprimés, propositions non confirmées des missions ouvertes retirées.
  - Site : refusé (409) s'il reste des créneaux à venir ou une mission ouverte.
- DELETE type : refusé (409) s'il est attribué à un salarié actif.
- Mission : `PENDING` → `AVAILABLE` ou `UNAVAILABLE` (réponse modifiable) → `CONFIRMED` par le responsable, ce qui crée le créneau.
  - Seuls les salariés `AVAILABLE` sont confirmables, dans la limite de `slots`.
  - Tous les postes pourvus : `FILLED`. Clôture manuelle : `CLOSED`. Dans les deux cas, les autres propositions `PENDING` ou `AVAILABLE` passent à `NOT_RETAINED`.
- E-mails, si le modèle est activé : `PLANNING_CHANGE` à chaque ajout, modification ou suppression de créneau, `MISSION_PROPOSAL` à chaque destinataire. Changer le salarié d'un créneau envoie « Suppression » à l'ancien et « Ajout » au nouveau.
- Variables des modèles : `prenom`, `nom`, `entreprise`, `changement`, `site`, `date`, `horaire`.

## À prévoir côté backend

- Première connexion d'un salarié : invitation par e-mail pour choisir son mot de passe. Le front n'a pas encore cet écran (le mode démonstration utilise `demo`).
- Mot de passe oublié, expiration et renouvellement du token.
