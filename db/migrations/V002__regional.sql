-- Regional data: search and ordering of places, NUTS codes of Eurostat, further units and sources.
alter table market.region
  add column nuts_code text,
  add column search_name text not null default '',
  -- Only for the order of search hits. The figures shown to visitors are observations.
  add column inhabitants integer check (inhabitants >= 0);

update market.region set nuts_code = 'DE' where official_key = 'DE';

create unique index on market.region (level, official_key) where valid_to is null;
create index on market.region (parent_id);

alter table market.indicator drop constraint indicator_unit_check;
alter table market.indicator add constraint indicator_unit_check check (
  unit in ('percent', 'index', 'million_eur', 'thousand_persons', 'persons', 'years', 'eur', 'cases')
);

-- Licence terms as published by the providers, read on 2026-12-27.
insert into market.source (key, name, url, license, attribution) values
  ('destatis', 'Statistisches Bundesamt (Destatis)', 'https://www.destatis.de/',
   'Register of municipalities: reproduction and distribution with attribution; GENESIS tables: Datenlizenz Deutschland – Namensnennung – Version 2.0',
   'Quelle: Statistisches Bundesamt (Destatis)'),
  ('labour_agency', 'Statistik der Bundesagentur für Arbeit', 'https://statistik.arbeitsagentur.de/',
   'Free use with attribution and a link to the homepage; do not alter the contents, mark own calculations',
   'Quelle: Statistik der Bundesagentur für Arbeit'),
  ('openplz', 'OpenPLZ API', 'https://www.openplzapi.org/',
   'Open Database License (ODbL) 1.0, extracted from OpenStreetMap',
   'Postleitzahlen: OpenPLZ, © OpenStreetMap-Mitwirkende (ODbL)');

insert into market.indicator (key, unit, decimals, flat_threshold) values
  ('inhabitants', 'persons', 0, 0),
  ('unemployment_rate', 'percent', 1, 0.2),
  ('median_age', 'years', 1, 0.2),
  ('gdp_per_capita', 'eur', 0, 500),
  ('company_insolvencies', 'cases', 0, 0);
