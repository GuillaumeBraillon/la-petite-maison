-- Tarif automatique compté en nuits (jours calendaires à l'heure de Paris) au lieu
-- d'un arrondi des heures : du vendredi 8 h au dimanche 22 h = 2 nuits (l'ancien
-- calcul arrondissait 62 h à 3 jours). Même règle que `getDurationDays` dans l'app
-- (src/utils/rentalUtils.ts, test de parité) : les deux doivent rester identiques,
-- car la RLS compare le tarif envoyé par un profil restreint à cette fonction.
-- Les tarifs déjà enregistrés ne changent pas.

create or replace function public.auto_rental_price(
  calc_start_date timestamp with time zone,
  calc_end_date timestamp with time zone,
  calc_guest_count integer
) returns numeric
  language sql
  stable
as $$
  select greatest(
      1,
      (calc_end_date at time zone 'Europe/Paris')::date - (calc_start_date at time zone 'Europe/Paris')::date
    )::numeric
    * greatest(calc_guest_count, 1)::numeric
    * 5::numeric;
$$;
