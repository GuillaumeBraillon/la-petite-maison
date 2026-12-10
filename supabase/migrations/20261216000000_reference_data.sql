-- ROADMAP DB-01 : données de référence d'une base neuve.
--
-- La baseline (20261215000000) ne contient que le schéma : les catégories système, créées
-- autrefois par la migration archivée 20261026_add_financial_management.sql puis codées par
-- 20261212000000, et la ligne unique de la page publique n'y figurent pas. Sans elles, une base
-- reconstruite ne peut pas enregistrer un paiement (catégorie « Locations » introuvable) et la
-- page /presentation ne se charge pas.
--
-- Production : aucun effet. Les catégories ne sont créées que si la table est vide, et la page
-- publique seulement si sa ligne n'existe pas.

insert into public.financial_categories (transaction_type, name, is_system, code)
select seed.transaction_type, seed.name, true, seed.code
from (
  values
    ('income', 'Locations', 'rentals'),
    ('income', 'Versements des propriétaires', 'owner_contributions'),
    ('income', 'Autres revenus', null),
    ('expense', 'Électricité', null),
    ('expense', 'Impôts et taxes', null),
    ('expense', 'Achats et équipements', null),
    ('expense', 'Entretien et réparations', null),
    ('expense', 'Autres dépenses', null)
) as seed(transaction_type, name, code)
where not exists (select 1 from public.financial_categories);

insert into public.public_page (id) values (1)
on conflict (id) do nothing;
