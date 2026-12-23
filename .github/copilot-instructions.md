# 🏡 La Petite Maison — Instructions GitHub Copilot

## Vue d'ensemble du projet

Application web de gestion des locations de la maison familiale "La Petite Maison".
WebApp responsive (desktop) et installable sur mobile (PWA).

---

## Stack technique

| Couche      | Technologie                            |
| ----------- | -------------------------------------- |
| Frontend    | React 18 + TypeScript (strict)         |
| Styling     | Tailwind CSS                           |
| Icônes      | lucide-react                           |
| Backend     | Supabase (PostgreSQL + Auth + Storage) |
| Auth        | Google OAuth via Supabase              |
| Hébergement | Vercel                                 |
| CI/CD       | GitHub Actions                         |
| Linter      | ESLint                                 |

---

## Configuration TypeScript

```json
// tsconfig.json — toujours en mode strict
{
  "compilerOptions": {
    "strict": true,
    "noImplicitAny": true,
    "strictNullChecks": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true
  }
}
```

---

## Variables d'environnement requises

```env
VITE_SUPABASE_URL=https://<project-id>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key-publique>
```

---

## Architecture des fichiers

```
src/
├── types.ts                        # ✅ Source de vérité — types métier
├── componentProps.ts               # Props des composants et des pages
├── App.tsx                         # Point d'entrée, routing, gestion des vues principales
├── main.tsx
│
├── services/
│   ├── supabaseClient.ts           # Initialisation du client Supabase
│   ├── api.ts                      # READ — chargement initial des données
│   ├── apiCrud.ts                  # CREATE / UPDATE / DELETE
│   ├── apiMappers.ts               # Conversion DB (snake_case) ↔ App (camelCase)
│   ├── dbTypes.ts                  # Types PostgreSQL (snake_case) — interfaces DB brutes
│   ├── rentalStatus.ts             # Référentiel statuts (labels, couleurs, variants)
│   └── messageCatalog.ts           # Textes centralisés (toasts + notifications push)
│
├── contexts/
│   ├── ErrorContext.tsx            # State management global des erreurs
│   └── ToastContext.tsx            # State management global des toasts
│
├── components/
│   ├── ErrorBoundary.tsx           # Capture des erreurs React
│   │
│   ├── ui/                         # Atoms & Molecules (Atomic Design)
│   │   ├── Button.tsx
│   │   ├── Input.tsx
│   │   ├── Select.tsx
│   │   ├── Modal.tsx
│   │   ├── Badge.tsx
│   │   ├── Card.tsx
│   │   ├── ErrorDisplay.tsx        # Composant réutilisable d'affichage d'erreur
│   │   ├── ErrorModal.tsx          # Modal pour erreurs handlers
│   │   ├── ConfirmDialog.tsx       # Confirmation d'action destructive (suppression, etc.)
│   │   └── ToastViewport.tsx       # Rendu global des toasts
│   │
│   ├── members/                    # Gestion des membres
│   │   ├── MemberForm.tsx
│   │   ├── MemberCard.tsx
│   │   └── MemberList.tsx
│   │
│   ├── rentals/                    # Gestion des locations
│   │   ├── RentalForm.tsx
│   │   ├── RentalCard.tsx
│   │   ├── RentalDetail.tsx
│   │   └── RentalList.tsx
│   │
│   ├── calendar/                   # Vue calendrier
│   │   ├── CalendarView.tsx
│   │   ├── CalendarCell.tsx
│   │   └── RentalBadge.tsx
│   │
│   └── dashboard/                  # KPIs et cartes
│       ├── KpiCard.tsx
│       └── DashboardStats.tsx
│
└── pages/
    ├── DashboardPage.tsx
    ├── MembersPage.tsx
    ├── RentalsPage.tsx
    └── CalendarPage.tsx
```

---

## Règles de nommage — OBLIGATOIRES

### Convention snake_case ↔ camelCase

- **Base de données Supabase** → toujours `snake_case` (ex: `first_name`, `created_at`, `owner_id`)
- **TypeScript App** → toujours `camelCase` (ex: `firstName`, `createdAt`, `ownerId`)
- **Les conversions se font UNIQUEMENT dans `services/apiMappers.ts`**
- `services/api.ts` et `services/apiCrud.ts` utilisent les mappers, jamais de conversion inline

```typescript
// ✅ CORRECT — dans apiMappers.ts
export const mapMemberFromDb = (db: DbMember): Member => ({
  id: db.id,
  firstName: db.first_name,
  lastName: db.last_name,
  createdAt: db.created_at,
  ownerId: db.owner_id,
});

export const mapMemberToDb = (member: Partial<Member>): Partial<DbMember> => ({
  first_name: member.firstName,
  last_name: member.lastName,
  owner_id: member.ownerId,
});

// ❌ INTERDIT — dans api.ts ou apiCrud.ts
const member = { firstName: data.first_name }; // NON
```

---

## Règle Atomic Design — OBLIGATOIRE

> **Ne jamais définir de sous-composants dans le corps d'un composant parent.**
> Toujours les extraire dans un fichier séparé ou hors du rendu.

```typescript
// ❌ INTERDIT
const ParentComponent = () => {
  const SubComponent = () => <div>...</div>; // NON — défini dans le corps
  return <SubComponent />;
};

// ✅ CORRECT — SubComponent est dans son propre fichier
// components/ui/SubComponent.tsx
export const SubComponent = () => <div>...</div>;

// components/ParentComponent.tsx
import { SubComponent } from './ui/SubComponent';
const ParentComponent = () => <SubComponent />;
```

---

## Types TypeScript (`types.ts`)

Les types métier (membres, locations, finances, notifications…) sont dans `types.ts`. Les props des composants et des pages sont dans `componentProps.ts` (ROADMAP FE-06).

```typescript
// types.ts — source de vérité unique

export type MemberRole = "admin" | "owner" | "sub_member";
export type MemberStatus = "family" | "friends" | "other";

export interface Member {
  id: string;
  label: string; // ex: "Copine de Nicole" — éditable
  firstName: string;
  lastName: string;
  role: MemberRole;
  status: MemberStatus;
  email: string;
  address?: string; // optionnel
  ownerId?: string; // lien vers le propriétaire parent (pour sub_member)
  createdAt: string;
  updatedAt: string;
}

export interface Rental {
  id: string;
  startDate: string; // ISO date — par défaut dimanche midi
  endDate: string; // ISO date — par défaut dimanche midi suivant
  ownerId: string; // propriétaire principal
  subMemberId?: string; // enfant / membre
  guestCount: number; // nombre de personnes
  price: number; // tarif libre
  status: RentalStatus;
  notes?: string; // commentaires post-location
  electricityStart?: number;
  electricityEnd?: number;
  createdAt: string;
  updatedAt: string;
}

export type RentalStatus = "pending" | "confirmed" | "rejected" | "completed";

export interface AppError {
  message: string;
  code?: string;
  context?: string;
}
```

---

## Types DB (`services/dbTypes.ts`)

```typescript
// dbTypes.ts — reflet exact des tables Supabase (snake_case)

export interface DbMember {
  id: string;
  label: string;
  first_name: string;
  last_name: string;
  role: string;
  status: string;
  email: string;
  address: string | null;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbRental {
  id: string;
  start_date: string;
  end_date: string;
  owner_id: string;
  sub_member_id: string | null;
  guest_count: number;
  price: number;
  status: string;
  notes: string | null;
  electricity_start: number | null;
  electricity_end: number | null;
  created_at: string;
  updated_at: string;
}
```

---

## Services

### `services/api.ts` — READ uniquement

```typescript
// api.ts — chargement initial, utilise toujours les mappers

import { supabase } from "./supabaseClient";
import { mapMemberFromDb, mapRentalFromDb } from "./apiMappers";
import type { Member, Rental } from "../types";

export const fetchMembers = async (): Promise<Member[]> => {
  const { data, error } = await supabase.from("members").select("*");
  if (error) throw error;
  return (data ?? []).map(mapMemberFromDb);
};

export const fetchRentals = async (): Promise<Rental[]> => {
  const { data, error } = await supabase.from("rentals").select("*");
  if (error) throw error;
  return (data ?? []).map(mapRentalFromDb);
};
```

### `services/apiCrud.ts` — CREATE / UPDATE / DELETE

```typescript
// apiCrud.ts — utilise toujours les mappers avant/après appels Supabase

import { supabase } from "./supabaseClient";
import { mapMemberFromDb, mapMemberToDb, mapRentalFromDb, mapRentalToDb } from "./apiMappers";
import type { Member, Rental } from "../types";

export const createMember = async (member: Omit<Member, "id" | "createdAt" | "updatedAt">): Promise<Member> => {
  const dbPayload = mapMemberToDb(member);
  const { data, error } = await supabase.from("members").insert(dbPayload).select().single();
  if (error) throw error;
  return mapMemberFromDb(data);
};

export const updateMember = async (id: string, updates: Partial<Member>): Promise<Member> => {
  const dbPayload = mapMemberToDb(updates);
  const { data, error } = await supabase.from("members").update(dbPayload).eq("id", id).select().single();
  if (error) throw error;
  return mapMemberFromDb(data);
};

export const deleteMember = async (id: string): Promise<void> => {
  const { error } = await supabase.from("members").delete().eq("id", id);
  if (error) throw error;
};

// Même pattern pour createRental, updateRental, deleteRental
```

---

## Gestion des erreurs

### `contexts/ErrorContext.tsx`

```typescript
import { createContext, useContext, useState, useCallback } from 'react';
import type { AppError } from '../types';

interface ErrorContextValue {
  error: AppError | null;
  setError: (error: AppError | null) => void;
  clearError: () => void;
}

const ErrorContext = createContext<ErrorContextValue | null>(null);

export const ErrorProvider = ({ children }: { children: React.ReactNode }) => {
  const [error, setErrorState] = useState<AppError | null>(null);
  const setError = useCallback((e: AppError | null) => setErrorState(e), []);
  const clearError = useCallback(() => setErrorState(null), []);
  return (
    <ErrorContext.Provider value={{ error, setError, clearError }}>
      {children}
    </ErrorContext.Provider>
  );
};

export const useError = (): ErrorContextValue => {
  const ctx = useContext(ErrorContext);
  if (!ctx) throw new Error('useError must be used within ErrorProvider');
  return ctx;
};
```

### `contexts/ToastContext.tsx` et `components/ui/ToastViewport.tsx`

Le feedback utilisateur rapide (succès/erreur d'action) passe par le service global de toast.

```typescript
import { useToast } from "../contexts/ToastContext";

const { showToast } = useToast();

showToast({
  variant: "success",
  title: "Membre créé",
  message: "Le membre a été ajouté.",
});

showToast({
  variant: "error",
  title: "Erreur",
  message: "Impossible d'enregistrer les modifications.",
});
```

Règles d'usage :

- Utiliser les toasts pour les retours d'action réussis et les informations (CRUD réussi, statut mis à jour, rien à enregistrer…)
- Une erreur = une seule fenêtre : `setError(...)` via `ErrorContext` affiche `ErrorModal`, avec le bouton « Envoyer l'erreur » qui permet au membre de transmettre l'erreur à l'administrateur (FE-03)
- Ne pas appeler de toast directement dans les services API (`api.ts`, `apiCrud.ts`) : déclencher côté hook/page/composant UI
- Garder des messages courts, clairs, orientés action

Checklist PR — Toast vs ErrorContext :

- Action utilisateur réussie (create/update/delete, statut changé) → `showToast({ variant: "success", ... })`
- Échec d'une action → `setError(buildAppError(...))` avec un `context` lisible, **sans** toast d'erreur en plus et sans `ErrorDisplay` dans la page (sinon l'erreur s'affiche deux fois)
- Erreur de chargement d'une page qui a son propre état (ex. Finances) → `ErrorDisplay` dans la page avec « Réessayer », sans `setError`
- Erreur dans une modale qui gère son propre message (ex. préférences de notifications) → message dans la modale, sans toast
- Ne jamais émettre de toast depuis `api.ts` / `apiCrud.ts` (seulement dans hooks/pages/composants)
- Vérifier les textes : titre court, message actionnable, vocabulaire cohérent dans toute l'app

---

## Authentification & Rôles

### Rôles

| Rôle         | `isEditor` | Description                    | Permissions                                                                                                                                                                         |
| ------------ | ---------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin`      | —          | Administrateur                 | Tous les droits (CRUD locations + membres, tous statuts, validation)                                                                                                                |
| `owner`      | `true`     | Propriétaire éditeur           | Tous les droits sur locations & membres (statuts libres, suppression, création de membres « Famille & Amis »), sauf autorisation des comptes, rôle et statut Validateur (admin, D6) |
| `owner`      | `false`    | Propriétaire non-éditeur       | Créer des demandes (statut forcé `pending`), voir + éditer ses propres locations (champs limités)                                                                                   |
| `sub_member` | —          | Enfant/petit-enfant d'un owner | Créer des demandes, voir le calendrier + détails, éditer ses propres locations (champs limités)                                                                                     |

### Règles d'édition par rôle

| Champ du formulaire             | `admin` / `owner` éditeur | `owner` non-éditeur (sa location) | `sub_member` (sa location) |
| ------------------------------- | :-----------------------: | :-------------------------------: | :------------------------: |
| Date début / Date fin           |            ✅             |                ✅                 |             ✅             |
| Nombre de personnes             |            ✅             |                ✅                 |             ✅             |
| Notes / commentaires            |            ✅             |                ✅                 |             ✅             |
| Tarif                           |            ✅             |                ❌                 |             ❌             |
| Statut                          |            ✅             |       ❌ (forcé `pending`)        |    ❌ (forcé `pending`)    |
| Propriétaire / membre           |            ✅             |             ❌ (figé)             |         ❌ (figé)          |
| Infos post-location (completed) |            ✅             |                ❌                 |             ❌             |

> **Règle clé** : Un `owner` non-éditeur ne peut éditer que ses propres locations (`ownerId === member.id`).
> Un `sub_member` ne peut éditer que les locations où il est référencé comme membre (`subMemberId === member.id`).
> Un `sub_member` **ne peut pas** modifier les locations de son owner parent.

### Implémentation des permissions (`services/permissions.ts`)

- `getPermissions(member)` → objet `Permissions` basé sur le rôle et `isEditor`
- `isRentalInMemberScope(member, rental)` → `true` si la location est dans le périmètre du membre :
  - Admin / owner éditeur : toujours `true`
  - Owner non-éditeur : `rental.ownerId === member.id`
  - Sub_member : `rental.subMemberId === member.id` uniquement
- `getRentalActionPermissions(member, rental)` → `canEdit`, `canDelete`, `canEditStatus`, `canTogglePayment` :
  - un profil non validateur ne modifie que les notes d'une location **payée ou terminée** (décision D8, `restrictRentalEdit`, même règle dans `restricted_rental_update_is_safe`) ;
  - suppression d'une location **payée ou terminée** réservée aux admins et owners éditeurs (décision D3, même règle dans les policies `rentals_*_delete_own_scope`) ;
  - supprimer une location annule ses revenus dans les Finances ; la refuser la repasse « non payée » et annule aussi ses revenus (triggers `trg_void_rental_income_on_delete` / `_on_reject`).

```typescript
// Utilisation type dans les pages
const permissions = getPermissions(currentMember ?? null);

// Actions sur une location (RentalDetail, RentalCard) : une seule source
const { canEdit, canDelete, canEditStatus, canTogglePayment } = getRentalActionPermissions(currentMember ?? null, rental);

// canEdit dans RentalForm (création)
canEdit={true} // toujours — le formulaire applique isRestricted en interne
```

### Auth Google OAuth

```typescript
// Connexion via Google
const { error } = await supabase.auth.signInWithOAuth({ provider: "google" });

// Déconnexion
await supabase.auth.signOut();

// Session courante
const {
  data: { session },
} = await supabase.auth.getSession();
```

---

## Fonctionnalités principales

### 📅 Calendrier des locations

- Vue calendrier et vue tableau (basculement)
- Sélection de période : par défaut **dimanche midi → dimanche midi suivant**
- Affichage sur la période : nom du locataire, libellé, tarif
- En mobile, si un membre est renseigné : affichage **Membre (Owner)**
- Clic sur une période → vue détail complète
- Création rapide de membre si inexistant
- Modification de la location depuis la vue détail

### 👤 Membres

- Libellé éditable (ex: "Copine de Nicole")
- Prénom, nom, statut (famille / amis / autre — éditable)
- Email, adresse postale (optionnelle)
- Rôle (admin / owner / sub_member)
- Lien optionnel vers un owner parent (pour sub_member)

### 📋 Location

- Sélection du membre propriétaire (autocomplete)
- Sélection du membre (autocomplete)
- Création rapide de membre inline
- En demande de location, un `owner` (même non éditeur) peut créer un membre inline
- Un `sub_member` ne peut pas créer de membre inline (champ membre figé)
- Dans le mini-formulaire inline, le rôle est forcé à `sub_member` (pas de select de rôle)
- Nombre de personnes
- Tarif libre
- Infos post-location : commentaires, relevé électrique (début / fin)

### 📊 Dashboard

- KPI cards : nombre de locations, revenus, taux d'occupation, prochain séjour
- Bloc statuts global compact (4 statuts sur une ligne, même style que le détail par propriétaire)
- KPI propriétaire additionnelle : **Sous location** (locations avec membre)
- Vue synthétique du calendrier
- Alertes / demandes en attente (pour les admins)

---

## Schema SQL Supabase (référence)

```sql
-- Table members
create table members (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  first_name text not null,
  last_name text not null,
  role text not null check (role in ('admin', 'owner', 'sub_member')),
  status text not null default 'family' check (status in ('family', 'friends', 'other')),
  email text,
  address text,
  owner_id uuid references members(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Table rentals
create table rentals (
  id uuid primary key default gen_random_uuid(),
  start_date timestamptz not null,
  end_date timestamptz not null,
  owner_id uuid not null references members(id),
  sub_member_id uuid references members(id),
  guest_count integer not null default 1,
  price numeric(10,2) not null default 0,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected', 'completed')),
  notes text,
  electricity_start numeric,
  electricity_end numeric,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Row Level Security
alter table members enable row level security;
alter table rentals enable row level security;
```

---

## En-têtes de sécurité (`vercel.json`)

- CSP bloquante (`Content-Security-Policy`, ROADMAP SEC-02, depuis 0.3.130) : ce qui n'est pas autorisé est bloqué, et la violation est envoyée à l'Edge Function `csp-report`, qui la journalise sans paramètres d'URL (journaux conservés environ un jour).
- Sources autorisées : le site lui-même, Supabase (`https://` et `wss://` du projet), polices Google, `data.education.gouv.fr` (vacances scolaires), photos de profil Google (`*.googleusercontent.com`) et `homeassistant.maison.guillaumebraillon.fr` (photo de profil d'un compte), scripts et mesures Vercel.
- **Toute nouvelle source externe** (appel `fetch`, image, script, police) doit être ajoutée à la directive correspondante (`connect-src`, `img-src`, `script-src`, `font-src`), sinon elle est bloquée en production. `npm run dev` n'envoie pas ces en-têtes : le blocage ne se voit pas en local.
- Aussi envoyés : `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (caméra, micro et géolocalisation désactivés).

## PWA — manifest & service worker

```json
// public/manifest.json
{
  "name": "La Petite Maison",
  "short_name": "Petite Maison",
  "description": "Gestion des locations de La Petite Maison",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#2563eb",
  "icons": [
    { "src": "/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
    // … voir public/manifest.json (lang, scope, icônes 192/512 « any » et « maskable »)
  ]
}
```

- Les icônes `maskable` ont un fond blanc et une marge (zone sûre) : ne pas réutiliser `icon-512.png`, que le masque rognerait.
- Le Service Worker n'a **pas** de gestionnaire `fetch` (aucun cache, pas de mode hors-ligne).
- Nouvelle version : `vite.config.ts` publie `/version.json` (`buildId` = commit) ; `useAppUpdate` le compare à `__APP_BUILD_ID__` au retour au premier plan, et `AppUpdateBanner` propose « Mettre à jour » (rechargement).

---

## Push Notifications

### Vue d'ensemble

Le système repose sur **Web Push + VAPID** (sans Firebase). L'architecture implique :

1. Le browser souscrit via l'API `PushManager` et stocke l'abonnement en base
2. L'app déclenche l'Edge Function Supabase `send-push` (fire-and-forget) sur les événements métier
3. L'Edge Function résout les destinataires, envoie les notifications via `web-push`, purge les souscriptions invalides
4. Le Service Worker reçoit l'événement `push` et affiche la notification

### Variables d'environnement requises

```env
# Côté frontend (Vite)
VITE_VAPID_PUBLIC_KEY=<clé-publique-VAPID>

# Côté Supabase Edge Function (secrets Supabase)
VAPID_PUBLIC_KEY=<clé-publique-VAPID>
VAPID_PRIVATE_KEY=<clé-privée-VAPID>
VAPID_SUBJECT=mailto:notifications@lapetitemaison.guillaumebraillon.fr
```

Génération des clés : `npx web-push generate-vapid-keys`

### Types (`types.ts`)

```typescript
export type NotificationType =
  | "rental_created" // nouvelle demande de location
  | "rental_confirmed" // location confirmée
  | "rental_rejected" // location refusée
  | "rental_reminder" // rappel J-7 / J-1
  | "rental_completed" // location clôturée
  | "request_pending"; // demande en attente de validation

export interface PushSubscriptionRecord {
  id: string;
  userId: string; // auth.users.id
  endpoint: string;
  p256dh: string;
  auth: string;
  createdAt: string;
}

export interface NotificationPayload {
  type: NotificationType;
  title: string;
  body: string;
  url?: string;
}
```

### Table Supabase (`push_subscriptions`)

```sql
create table push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz default now()
);

create index on push_subscriptions (user_id);

alter table push_subscriptions enable row level security;
create policy "Users manage own subscriptions"
  on push_subscriptions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

Le trigger `trg_members_purge_push_subscriptions` (ROADMAP SEC-06) supprime les abonnements d'un membre désactivé, supprimé ou rattaché à un autre compte.

### Service `pushNotifications.ts`

Gère la souscription côté navigateur :

- `requestPermission()` → demande la permission browser
- `subscribeToPush(userId)` → souscrit via `PushManager` et persiste dans Supabase
- `unsubscribeFromPush(userId)` → désabonne et supprime de Supabase
- `isSubscribed()` → vérifie l'état courant

La clé publique VAPID est lue depuis `import.meta.env.VITE_VAPID_PUBLIC_KEY`.

### Hook `usePushNotifications`

```typescript
const { isSupported, isSubscribed, permission, subscribe, unsubscribe, loading, error } = usePushNotifications();
```

Expose l'état complet de la souscription. Utilisé par `NotificationToggle`.

### Composant `NotificationToggle`

Bouton Bell/BellOff dans `UserInfoCard`. Affiche l'état d'abonnement et permet de basculer la souscription. N'est rendu que si `isSupported === true`.

### `UserInfoCard` — compte & notifications

Règles d'implémentation :

- Afficher le rôle membre (`Admin` / `Propriétaire` / `Membre`) et `Validateur` si `role=owner && isEditor=true`
- Comptes Google OAuth : **ne pas** afficher les actions "Changer l'email" / "Changer le mot de passe"
- Comptes email/password : autoriser changement d'email (modale) et reset mot de passe (email de réinitialisation)
- Modal notification : autoriser la suppression (`deleteNotification`) avec état `loading`
- En cas d'échec suppression : garder la modal ouverte + afficher l'erreur + toast error
- En cas de succès suppression : fermer la modal + toast success

### Service Worker (`public/sw.js`)

Gère deux événements :

```javascript
// Réception d'un push
self.addEventListener("push", (event) => {
  const { title, body, url } = event.data.json();
  event.waitUntil(self.registration.showNotification(title, { body, data: { url } }));
});

// Clic sur la notification
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow(event.notification.data?.url ?? "/"));
});
```

En plus, le Service Worker notifie les onglets ouverts (`clients.postMessage`) avec un événement `user-notifications-updated` pour déclencher un refresh côté app (compteur non lues + données métiers).

### Edge Function `send-push` (`supabase/functions/send-push/index.ts`)

Déployée sur Supabase (Deno runtime). Utilise `npm:web-push@3.6.7`.

**Résolution des destinataires** — trois mécanismes d'adressage :

| Champ de la requête                 | Description                                                                |
| ----------------------------------- | -------------------------------------------------------------------------- |
| `userId` / `userIds`                | Auth user IDs directs — **appels internes (service-role) uniquement**      |
| `memberEmails`                      | Emails des membres (50 max) → `members.auth_user_id` des membres autorisés |
| `topic: "admins_and_owner_editors"` | Tous les admins + tous les owners ayant `is_editor = true`                 |
| `topic: "all"`                      | Abonnés push encore autorisés — **admins et appels internes uniquement**   |

**Durcissement et diagnostics** :

- Contrôle d'accès explicite du caller (Bearer token valide + membre `is_allowed = true`)
- Résolution `memberEmails` vers les seuls membres autorisés ; les emails non résolus sont comptés dans les logs (`unresolvedMemberCount`), jamais renvoyés dans la réponse
- Logs structurés (`received`, `completed`, `delivery_failed`, `unhandled`)
- Destinataires toujours filtrés sur `members.is_allowed = true` ; `auth.admin.listUsers()` n'est appelé qu'en secours, pour un membre autorisé sans `auth_user_id`
- Compte non autorisé : uniquement une notification `request_pending` aux validateurs, s'il a une fiche membre, et au plus une fois par 24 h

**Purge automatique** : les endpoints qui retournent HTTP 404 ou 410 sont supprimés de `push_subscriptions`.

**Déploiement** :

```bash
npm run supabase:deploy -- send-push
```

### Suggestions (`suggestionNotifications.ts`)

`createSuggestionMessage` (apiCrud) appelle `void notifySuggestionPosted(message)` : push `suggestion_posted` (lien `/?view=suggestions`) et email `suggestionPostedTemplate` à tous les membres autorisés sauf l'auteur, par paquets de 50 (`chunkRecipients`). Un nouveau type de notification doit être ajouté à la fois dans `NotificationType` (`types.ts`), dans `send-push` (`NOTIFICATION_TYPES`) et dans la contrainte SQL `user_notifications_type_check`.

### Déclencheurs métier (`rentalNotifications.ts`)

Trois fonctions **fire-and-forget** (ne bloquent jamais le flux CRUD) :

```typescript
// 1. Nouvelle demande → notifie is_editor=true + owner + subMember (si applicable)
//    Messages personnalisés par destinataire (owner/subMember)
void notifyNewRental(rental);

// 2. Changement de statut (pending/confirmed/rejected) → notifie owner + subMember
//    Messages personnalisés selon destinataire, avec nom du subMember côté owner
//    Le 2ème param évite une notification si le statut n'a pas changé
void notifyStatusChange(rental, previousStatus?);

// 3. Clôture (status → completed) → notifie owner + subMember avec récapitulatif
//    (dates prévues/réelles, durée, personnes, coût électricité, coût/jour, total)
void notifyCompleted(rental);

// 4. Suppression d'une location (deleteRental) → notifie owner + subMember
void notifyDeletedRental(rental);
```

Règles de contenu :

- Les textes utilisateurs (toasts + push) sont centralisés dans `services/messageCatalog.ts`. Les textes des notifications de location (`PUSH_MESSAGES.rental`, emails, liens d'agenda) sont dans `supabase/functions/_shared/`, partagés avec les Edge Functions et réexportés par `src/` (ROADMAP NOTIF-01) : les modifier là-bas
- Ne pas écrire de texte métier inline dans les hooks/pages/services quand un message existe déjà dans le catalogue

### Intégration dans `apiCrud.ts`

```typescript
// createRental → après insert
const created = mapRentalFromDb(data);
void notifyNewRental(created);
return created;

// updateRental → après update, si status modifié
if (updates.status !== undefined) {
  if (updates.status === "completed") void notifyCompleted(updated);
  else void notifyStatusChange(updated, previousStatus); // previousStatus = 3ème param optionnel
}

// deleteRental → après delete
void notifyDeletedRental(deletedRental);
```

### Appel de `updateRental` — bonne pratique

Passer le statut courant comme 3ème argument pour éviter les fausses notifications :

```typescript
// ✅ RECOMMANDÉ — pas de notification si le statut n'a pas changé
await updateRental(rental.id, updates, rental.status);

// ⚠️ ACCEPTABLE — notifie toujours quand updates.status est défini
await updateRental(rental.id, updates);
```

---

## Modal "Nouveautés" (`WhatsNewModal`)

Affichée automatiquement une seule fois par version dès que l'utilisateur est authentifié et autorisé.

### Principe

- La version courante vient de `package.json` (lue par `hooks/useWhatsNew.ts`)
- Le contenu vient de `WHATS_NEW.md` (langage simple, destiné aux utilisateurs)
- La dernière version vue est stockée dans `localStorage` (clé `whats_new_last_seen_version`)
- Si `package.json version ≠ localStorage` **et** que la version existe dans `WHATS_NEW.md` → modal affichée → `localStorage` mis à jour au dismiss

### Fichiers

| Fichier                               | Rôle                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------- |
| `WHATS_NEW.md`                        | ✅ **À maintenir à chaque release** — notes user-friendly, langage simple             |
| `CHANGELOG.md`                        | Notes techniques pour les développeurs — inchangé                                     |
| `src/services/changelogParser.ts`     | Parser générique `parseVersionFromRaw(raw, version)` réutilisable                     |
| `src/services/whatsNewParser.ts`      | Importe `WHATS_NEW.md?raw` et délègue au parser générique                             |
| `src/hooks/useWhatsNew.ts`            | Compare version courante vs `localStorage`, expose `shouldShow` / `entry` / `dismiss` |
| `src/components/ui/WhatsNewModal.tsx` | Modal basée sur `Modal`, rendu `**gras**` → `<strong>` sans lib externe               |

### Format de `WHATS_NEW.md`

Même format que `CHANGELOG.md` — le parser est partagé :

```markdown
## [0.3.22] - 1 mars 2026

### Ce qui change pour vous

- **Fonctionnalité** : description simple et orientée utilisateur

### Corrections

- **Problème corrigé** : description de ce qui ne marchait pas avant
```

### Workflow de release — OBLIGATOIRE

> **Règle Copilot** : Dès qu'une demande implique une modification de `CHANGELOG.md`, ou une release, tu dois **toujours** effectuer les 2 actions suivantes dans la même réponse, sans attendre qu'on te le rappelle :

1. Ajouter l'entrée technique dans `CHANGELOG.md`
2. **Ajouter l'entrée user-friendly dans `WHATS_NEW.md`** avec le même numéro de version

> ⚠️ **Ne pas modifier `package.json`** : le bump de version est géré automatiquement par le hook git `pre-commit`.

Les deux fichiers `CHANGELOG.md` et `WHATS_NEW.md` sont **toujours mis à jour ensemble**. Ne jamais mettre à jour l'un sans l'autre.

> Si la version n'existe pas dans `WHATS_NEW.md`, la modal ne s'affiche pas.

### Versions techniques (ROADMAP OPS-05)

Une version sans changement visible pour les membres (refactorisation, tests, outillage) garde son entrée dans `WHATS_NEW.md`, exigée par le hook, mais **sans puce** :

```markdown
## [0.3.110] - 10 décembre 2026

_Version technique : rien ne change pour vous._
```

- La modal « Nouveautés » et l'historique l'ignorent (le parser ne garde que les entrées avec des puces).
- `ci.yml` n'envoie la notification de mise à jour que si au moins une des versions poussées depuis le dernier push a des puces (`scripts/should-notify-deploy.ts`, logique dans `src/services/releaseNotes.ts`). Plusieurs commits techniques peuvent donc être poussés sans déranger la famille.

### Intégration dans `components/app/AppShell.tsx`

```typescript
const { shouldShow: showWhatsNew, entries: whatsNewEntries, dismiss: dismissWhatsNew } = useWhatsNew();

// Dans AppShell — après ErrorModal, uniquement si authentifié :
{showWhatsNew && whatsNewEntry && <WhatsNewModal entry={whatsNewEntry} onDismiss={dismissWhatsNew} />}
```

---

## Conventions de code — rappels rapides

- **Toujours** typer explicitement les props des composants React
- **Toujours** utiliser `const` pour les fonctions fléchées
- **Jamais** de `any` — utiliser `unknown` si nécessaire
- **Jamais** de sous-composant dans le corps d'un composant parent
- **Toujours** extraire la logique métier dans des hooks custom (`hooks/useRentalModals.ts`, `hooks/useFinancials.ts`, etc.)
- **Toujours** passer par les mappers pour les conversions snake_case ↔ camelCase
- **Toujours** centraliser les textes utilisateur dans `services/messageCatalog.ts` (toasts + notifications)
- Pas de `console.*` : journaliser avec `services/logger.ts` ; passer par `ErrorContext` ou `ToastContext` pour l'affichage
- **Toujours** utiliser `ToastContext` (`showToast`) pour les feedbacks utilisateurs de succès/échec non bloquants
- **Toujours** utiliser une modale de confirmation (`ConfirmDialog` / `Modal`) pour les actions destructives ; ne pas utiliser `window.confirm`
- Tailwind : pas de style inline sauf cas exceptionnel justifié

---

## Commandes de démarrage

```bash
npm create vite@latest la-petite-maison -- --template react-ts
cd la-petite-maison
npm install
npm install @supabase/supabase-js lucide-react
npm install -D tailwindcss postcss autoprefixer eslint
npx tailwindcss init -p
```
