-- Canciones creadas o editadas desde la app. Tienen prioridad sobre los
-- archivos estáticos de public/data/songs con el mismo id.
create table if not exists canciones (
  id text primary key,
  data jsonb not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create or replace function set_updated_at()
returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

create or replace trigger canciones_updated_at
  before update on canciones
  for each row execute function set_updated_at();

alter table canciones enable row level security;

-- Sin login: cualquiera puede leer, crear y editar. No hay política de
-- borrado: desde la app una canción solo se oculta (activa = false), así que
-- nada se pierde por error.
create policy "public read canciones"   on canciones for select using (true);
create policy "public insert canciones" on canciones for insert with check (true);
create policy "public update canciones" on canciones for update using (true) with check (true);
