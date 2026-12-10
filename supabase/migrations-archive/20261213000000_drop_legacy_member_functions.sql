-- ROADMAP DB-01 : suppression de 4 fonctions héritées, relevées dans l'instantané de production
-- du 2026-12-09. Ni l'application, ni les Edge Functions, ni les policies, ni les autres fonctions
-- SQL ne les appellent : les policies utilisent les fonctions `current_member_*`.
-- Elles étaient `SECURITY DEFINER`, sans `search_path` fixé, et exécutables par `anon` via l'API.
-- Sans `cascade` : si un objet en dépendait malgré tout, la migration échouerait sans rien supprimer.

drop function if exists public.get_current_member_id();
drop function if exists public.get_current_member_role();
drop function if exists public.get_current_member_owner_id();
drop function if exists public.get_current_member_is_editor();
