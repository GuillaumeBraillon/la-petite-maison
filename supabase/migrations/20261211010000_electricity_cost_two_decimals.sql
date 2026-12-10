-- ROADMAP FIN-06 : `rentals.electricity_cost` était un `numeric` sans précision, alors que
-- `price` et `total_price` sont en `numeric(10,2)`. Un montant comme 12,345 € pouvait être
-- enregistré et faire varier les totaux d'un centime selon l'arrondi.
--
-- Le type n'est pas changé : des policies de `rentals` utilisent la colonne et il faudrait
-- les supprimer puis les recréer. Une contrainte impose à la place un montant positif
-- avec au plus 2 décimales. L'app arrondit déjà au centime avant l'envoi (`mapRentalToDb`).

-- Arrondi des valeurs existantes (le trigger de synchronisation financière recalcule
-- au passage les revenus des locations concernées, déjà arrondis au centime de son côté).
update public.rentals
set electricity_cost = round(electricity_cost, 2)
where electricity_cost is not null
  and electricity_cost <> round(electricity_cost, 2);

alter table public.rentals
  add constraint rentals_electricity_cost_check
  check (electricity_cost is null or (electricity_cost >= 0 and electricity_cost = round(electricity_cost, 2)));
