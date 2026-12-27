-- Market data. Expects the role groundy_read to exist (see db/init/01-roles.sql).
create schema market;

create table market.source (
  id bigint generated always as identity primary key,
  key text not null unique,
  name text not null,
  url text not null,
  license text not null,
  attribution text not null
);

create table market.indicator (
  id bigint generated always as identity primary key,
  key text not null unique,
  unit text not null check (unit in ('percent', 'index', 'million_eur', 'thousand_persons')),
  decimals integer not null check (decimals >= 0),
  flat_threshold numeric not null check (flat_threshold >= 0)
);

create table market.region (
  id bigint generated always as identity primary key,
  official_key text not null,
  level text not null check (level in ('country', 'state', 'district', 'municipality', 'district_type')),
  name text not null,
  parent_id bigint references market.region (id),
  district_type text,
  valid_from date not null,
  valid_to date check (valid_to > valid_from),
  unique (level, official_key, valid_from)
);

create table market.region_postal_code (
  region_id bigint not null references market.region (id),
  postal_code text not null check (postal_code ~ '^[0-9]{5}$'),
  primary key (region_id, postal_code)
);
create index on market.region_postal_code (postal_code);

create table market.series (
  id bigint generated always as identity primary key,
  indicator_id bigint not null references market.indicator (id),
  region_id bigint not null references market.region (id),
  source_id bigint not null references market.source (id),
  frequency text not null check (frequency in ('month', 'quarter', 'year')),
  variant text not null default '',
  external_key text,
  kind text not null check (kind in ('sourced', 'derived')),
  formula_version integer,
  unique (indicator_id, region_id, source_id, frequency, variant),
  check ((kind = 'derived') = (formula_version is not null))
);

create table market.import_run (
  id bigint generated always as identity primary key,
  source_id bigint not null references market.source (id),
  started_at timestamptz not null,
  finished_at timestamptz,
  status text not null check (status in ('running', 'succeeded', 'partial', 'failed')),
  rows_written integer not null default 0,
  error text
);
create index on market.import_run (source_id, id desc);

-- Revisions add rows: the latest recorded_at is the current value.
create table market.observation (
  series_id bigint not null references market.series (id),
  period date not null,
  value numeric not null check (value <> 'NaN'),
  status text not null check (status in ('final', 'provisional')),
  recorded_at timestamptz not null,
  import_run_id bigint not null references market.import_run (id),
  primary key (series_id, period, recorded_at)
);

create view market.latest_observation as
select distinct on (series_id, period)
  series_id, period, value, status, recorded_at, import_run_id
from market.observation
order by series_id, period, recorded_at desc;

-- Licence terms as published on the providers' websites, read on 2026-12-27.
insert into market.source (key, name, url, license, attribution) values
  ('ecb', 'Europäische Zentralbank', 'https://data.ecb.europa.eu/',
   'ESCB statistics reuse policy: free, also for commercial use; name the source, do not alter the statistics',
   'Quelle: EZB-Statistiken'),
  ('bundesbank', 'Deutsche Bundesbank', 'https://www.bundesbank.de/de/statistiken',
   'ESCB statistics reuse policy and terms of use: free, also for business use; name the source, do not alter the statistics',
   'Quelle: Deutsche Bundesbank'),
  ('eurostat', 'Eurostat', 'https://ec.europa.eu/eurostat/',
   'Commission reuse policy (CC BY 4.0): free, also for commercial use; name the source, state changes',
   'Quelle: Eurostat'),
  ('groundy', 'Groundy', 'https://github.com/knackos/groundy',
   'Own calculation; the terms of the inputs apply',
   'Eigene Berechnung');

insert into market.indicator (key, unit, decimals, flat_threshold) values
  ('deposit_rate', 'percent', 2, 0.1),
  ('mortgage_rate', 'percent', 2, 0.1),
  ('pfandbrief_yield', 'percent', 2, 0.1),
  ('inflation', 'percent', 1, 0.3),
  ('gdp_growth', 'percent', 1, 0.3),
  ('house_price_index', 'index', 1, 1.0),
  ('cpi', 'index', 1, 1.0),
  ('affordability_index', 'index', 1, 1.0),
  ('disposable_income', 'million_eur', 0, 5000),
  ('population', 'thousand_persons', 0, 50);

insert into market.region (official_key, level, name, valid_from) values
  ('DE', 'country', 'Deutschland', '1990-10-03');

grant usage on schema market to groundy_read;
grant select on all tables in schema market to groundy_read;
alter default privileges in schema market grant select on tables to groundy_read;
