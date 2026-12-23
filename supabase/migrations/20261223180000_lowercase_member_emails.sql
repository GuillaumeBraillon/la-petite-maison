-- AUDIT I9 : emails des membres en minuscules.
--
-- `send-email` cherche les adresses en minuscules : un membre saisi avec une majuscule ne
-- recevait aucun email jusqu'à sa première connexion. L'application enregistre désormais
-- toujours des minuscules (`mapMemberToDb`) ; cette migration corrige les fiches existantes.
-- Aucun doublon possible : l'index unique porte déjà sur lower(email). Rejouable sans effet.

update public.members
set email = lower(email)
where email is distinct from lower(email);
