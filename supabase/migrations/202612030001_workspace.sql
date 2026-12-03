-- Aplicar uma vez no projeto exclusivo Rocha Engenharia.
-- Os clientes acessam somente funções autenticadas da aplicação.
create table if not exists public.rocha_workspace (
 id text primary key check(id='main'), revision bigint not null default 0,
 data jsonb not null, updated_at timestamptz not null default now()
);
alter table public.rocha_workspace enable row level security;
revoke all on public.rocha_workspace from anon, authenticated;
grant all on public.rocha_workspace to service_role;
create table if not exists public.rocha_audit (
 id bigint generated always as identity primary key, actor uuid not null,
 action text not null, revision bigint not null, created_at timestamptz not null default now()
);
alter table public.rocha_audit enable row level security;
revoke all on public.rocha_audit from anon, authenticated;
grant all on public.rocha_audit to service_role;
grant usage, select on sequence public.rocha_audit_id_seq to service_role;
create or replace function public.rocha_commit(expected_revision bigint, next_data jsonb, actor_id uuid, action_name text)
returns bigint language plpgsql security definer set search_path=public as $$
declare new_revision bigint;
begin
 if auth.role() <> 'service_role' then raise exception 'forbidden'; end if;
 update public.rocha_workspace set data=next_data, revision=revision+1, updated_at=now()
 where id='main' and revision=expected_revision returning revision into new_revision;
 if new_revision is null then raise exception 'revision_conflict'; end if;
 insert into public.rocha_audit(actor,action,revision) values(actor_id,left(action_name,150),new_revision);
 return new_revision;
end $$;
revoke all on function public.rocha_commit(bigint,jsonb,uuid,text) from public,anon,authenticated;
grant execute on function public.rocha_commit(bigint,jsonb,uuid,text) to service_role;
-- Limite persistente: evita depender de memória efêmera das Functions.
create table if not exists public.rocha_ai_usage (
 actor uuid not null, bucket timestamptz not null, calls integer not null default 0,
 primary key(actor,bucket)
);
alter table public.rocha_ai_usage enable row level security;
revoke all on public.rocha_ai_usage from anon,authenticated;
grant all on public.rocha_ai_usage to service_role;
create or replace function public.rocha_ai_quota(actor_id uuid) returns boolean
language plpgsql security definer set search_path=public as $$
declare n integer;
begin
 if auth.role() <> 'service_role' then raise exception 'forbidden'; end if;
 insert into public.rocha_ai_usage values(actor_id,date_trunc('minute',now()),1)
 on conflict(actor,bucket) do update set calls=rocha_ai_usage.calls+1 returning calls into n;
 delete from public.rocha_ai_usage where bucket < now()-interval '2 days';
 return n<=8;
end $$;
revoke all on function public.rocha_ai_quota(uuid) from public,anon,authenticated;
grant execute on function public.rocha_ai_quota(uuid) to service_role;
