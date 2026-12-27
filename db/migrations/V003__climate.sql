-- Sun, precipitation and wind as grids of the German weather service: one row per line of cells.
-- Cells hold whole numbers: sun 1 kWh/m², precipitation 1 mm, wind 0.01 m/s. Null: no value.
insert into market.source (key, name, url, license, attribution) values
  ('dwd', 'Deutscher Wetterdienst', 'https://www.dwd.de/',
   'CC BY 4.0; HOSTRADA: GeoNutzV, free use with attribution',
   'Quelle: Deutscher Wetterdienst, Climate Data Center');

create table market.climate_grid (
  key text primary key check (key in ('sun', 'precipitation', 'wind')),
  source_id bigint not null references market.source (id),
  projection text not null check (projection in ('gk3', 'lcc')),
  column_count integer not null check (column_count > 0),
  row_count integer not null check (row_count > 0),
  -- Lower left corner, in metres of the projection
  x double precision not null,
  y double precision not null,
  cell_size double precision not null check (cell_size > 0)
);

-- Row 0 is the northernmost. The years are kept, so that an update only needs the new one.
create table market.climate_year (
  grid_key text not null references market.climate_grid (key) on delete cascade,
  year integer not null,
  row_number integer not null check (row_number >= 0),
  cells smallint[] not null,
  primary key (grid_key, year, row_number)
);

create table market.climate_period (
  grid_key text primary key references market.climate_grid (key) on delete cascade,
  first_year integer not null,
  last_year integer not null check (last_year >= first_year),
  -- Of all cells, in the same whole numbers as the cells
  average double precision not null,
  published_at timestamptz not null default now()
);

-- The mean of the years of the period
create table market.climate_mean (
  grid_key text not null references market.climate_period (grid_key) on delete cascade,
  row_number integer not null check (row_number >= 0),
  cells smallint[] not null,
  primary key (grid_key, row_number)
);
