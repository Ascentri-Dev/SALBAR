-- One row per emergency report, from LoRa (via the gateway) or from the mobile app.
-- Written only by services/serial-bridge using the secret key.
create table public.incidents (
  report_uuid      text primary key,
  incident_id      text not null,               -- shown on the dashboard; LoRa numbers repeat after a T-Beam reboot
  src_node         text not null default '',
  source           text not null default 'LORA_DIRECT',
  category         text not null default '',
  urgency          text not null default '',
  victim_count     integer not null default 0,
  raw_text         text not null default '',
  lat              double precision,            -- null = reported without any position
  lng              double precision,
  position_age_s   integer,                     -- null or 0 = live fix
  rssi             real,
  snr              real,
  status           text not null default 'UNASSIGNED'
                   check (status in ('UNASSIGNED', 'PROPOSAL_PENDING', 'DISPATCHED', 'RESOLVED')),
  assigned_unit_id text,
  dispatched_at    timestamptz,
  reported_at      timestamptz,                 -- when the phone saved it, if known
  received_at      timestamptz not null default now(),
  envelope         jsonb not null               -- the full message as the dashboard received it
);

create index incidents_received_at_idx on public.incidents (received_at desc);

-- Reports hold victims' messages and locations. Row level security with no policies means the
-- publishable (anon) key can read nothing; only the secret key, which bypasses it, can.
alter table public.incidents enable row level security;
revoke all on public.incidents from anon, authenticated;
grant select, insert, update on public.incidents to service_role;
