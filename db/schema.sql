-- GATEWAY — PostgreSQL schema (PostGIS optional; plain columns used here).
-- The prototype serves the demo airport from code (src/lib/airport/demo-airport.ts);
-- this schema is the target for production persistence. A repository that
-- reads these tables and returns the `AirportMap` type is a drop-in replacement
-- for the /api/airports/[iata]/map handler.

create table airport (
  id           text primary key,
  name         text not null,
  iata_code    char(3) not null unique,
  icao_code    char(4),
  country      text not null,
  city         text,
  origin_lng   double precision not null,   -- anchor for local metre coordinates
  origin_lat   double precision not null,
  bearing_deg  double precision not null default 0,
  is_demo      boolean not null default false,
  data_source  text not null,                -- 'official', 'osm', 'demo'
  data_version text,
  updated_at   timestamptz not null default now()
);

create table terminal (
  id           text primary key,
  airport_id   text not null references airport(id) on delete cascade,
  name         text not null,
  floor_levels jsonb not null                -- [{level, name, shortName, description}]
);

create type node_type as enum ('entrance','corridor','checkpoint','gate','elevator','escalator','stairs','poi');
create type zone_type as enum ('landside','airside');

create table path_node (
  id          text primary key,
  terminal_id text not null references terminal(id) on delete cascade,
  x_m         double precision not null,      -- local metres east of origin
  y_m         double precision not null,      -- local metres north of origin
  floor       smallint not null,
  node_type   node_type not null,
  zone        zone_type not null,
  name        text
);
create index on path_node (terminal_id, floor);

create type edge_kind as enum ('walk','travelator','elevator','escalator','stairs','security');

create table path_edge (
  id               text primary key,
  source_node      text not null references path_node(id) on delete cascade,
  destination_node text not null references path_node(id) on delete cascade,
  kind             edge_kind not null,
  distance_m       double precision not null,
  oneway           boolean not null default false,
  step_free        boolean not null,
  has_stairs       boolean not null,
  -- e.g. {"width_m": 3.2, "closed": false, "hours": "05:00-23:00"}
  accessibility_attributes jsonb not null default '{}'
);
create index on path_edge (source_node);
create index on path_edge (destination_node);

create table gate (
  id          text primary key,
  terminal_id text not null references terminal(id) on delete cascade,
  gate_code   text not null,
  pier        text,
  floor       smallint not null,
  x_m         double precision not null,
  y_m         double precision not null,
  node_id     text not null references path_node(id),
  is_bus_gate boolean not null default false,
  unique (terminal_id, gate_code)
);

create table checkpoint (
  id            text primary key,
  terminal_id   text not null references terminal(id) on delete cascade,
  name          text not null,
  description   text,
  floor         smallint not null,
  x_m           double precision not null,
  y_m           double precision not null,
  node_id       text not null references path_node(id),
  opening_hours text,                        -- 'HH:MM-HH:MM' local, null = 24h
  provider_ref  text                         -- id used by the wait-time provider
);

-- Time series of queue observations (live or simulated, never mixed silently).
create table checkpoint_wait (
  checkpoint_id  text not null references checkpoint(id) on delete cascade,
  observed_at    timestamptz not null,
  wait_minutes   integer,
  wait_min       integer,
  wait_max       integer,
  is_open        boolean not null,
  source         text not null check (source in ('live','cached','demo')),
  provider       text not null,
  primary key (checkpoint_id, observed_at)
);

create table poi (
  id          text primary key,
  terminal_id text not null references terminal(id) on delete cascade,
  name        text not null,
  category    text not null,
  subtitle    text,
  floor       smallint not null,
  zone        zone_type not null,
  x_m         double precision not null,
  y_m         double precision not null,
  node_id     text not null references path_node(id)
);

-- Flight cache (provider data is authoritative; this is a snapshot store).
create table flight (
  id                   text primary key,  -- '{carrier}{number}-{yyyy-mm-dd}'
  flight_number        text not null,
  airline_iata         text not null,
  airline_name         text,
  departure_airport    char(3) not null,
  destination          char(3) not null,
  terminal             text,
  gate                 text,
  departure_time       timestamptz not null,   -- scheduled
  estimated_departure  timestamptz,
  boarding_time        timestamptz,
  boarding_time_source text,
  status_code          text,
  status               text not null,
  delay_minutes        integer not null default 0,
  source               text not null check (source in ('live','cached','demo')),
  provider             text not null,
  fetched_at           timestamptz not null default now()
);
create index on flight (flight_number, departure_time);

create table flight_gate_change (
  flight_id  text not null references flight(id) on delete cascade,
  from_gate  text,
  to_gate    text,
  changed_at timestamptz not null,
  primary key (flight_id, changed_at)
);
