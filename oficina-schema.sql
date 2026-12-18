-- =====================================================================
--  Oficina do Rapha Madeiras — schema para o NEON (Data API + Neon Auth)
--
--  ANTES de rodar: no Console do Neon, neste projeto NOVO, ative o "Auth"
--  (login Google) e o "Data API" (com o Neon Auth como provedor). Isso cria
--  os papéis `authenticated` e `anonymous` e a função auth.user_id().
--
--  Depois: SQL Editor → cole tudo → Run.
--  Por último, rode o bloco "TORNAR ADMIN" do final, DEPOIS do 1º login
--  de cada conta na Oficina.
-- =====================================================================

-- Estado da Oficina: uma linha só, com tudo em JSON (cenas, placar, meta…)
create table if not exists public.oficina (
  id         int primary key default 1 check (id = 1),
  dados      jsonb not null default '{}'::jsonb,
  atualizado timestamptz not null default now()
);
insert into public.oficina (id) values (1) on conflict (id) do nothing;

-- Quem pode mexer (id do usuário do Neon Auth, em texto)
create table if not exists public.admins (
  user_id text primary key
);

create or replace function public.oficina_sou_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.user_id());
$$;

-- Salvar: só admin. Recebe o estado inteiro já mesclado pelo painel.
create or replace function public.oficina_salvar(novos jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.oficina_sou_admin() then
    raise exception 'Sem permissão para mexer na Oficina';
  end if;
  if novos is null or jsonb_typeof(novos) <> 'object' or pg_column_size(novos) > 200000 then
    raise exception 'Dados inválidos';
  end if;
  update public.oficina set dados = novos, atualizado = now() where id = 1;
end;
$$;

-- ---------- Permissões ----------
grant usage on schema public to authenticated, anonymous;
grant select on public.oficina to authenticated, anonymous;   -- os overlays leem sem login
revoke insert, update, delete on public.oficina from authenticated, anonymous;
grant execute on function public.oficina_sou_admin() to authenticated, anonymous;
grant execute on function public.oficina_salvar(jsonb) to authenticated;
revoke execute on function public.oficina_salvar(jsonb) from anonymous, public;

-- ---------- Segurança por linha (RLS) ----------
alter table public.oficina enable row level security;
alter table public.admins  enable row level security;

drop policy if exists oficina_ler on public.oficina;
create policy oficina_ler on public.oficina for select to anonymous, authenticated using (true);

drop policy if exists admins_eu on public.admins;
create policy admins_eu on public.admins for select to authenticated using (user_id = auth.user_id());

-- =====================================================================
--  TORNAR ADMIN — rode DEPOIS que cada pessoa entrar 1 vez na Oficina
--  com a conta Google (o login cria o usuário). Troque/adicione os e-mails.
-- =====================================================================
-- insert into public.admins (user_id)
-- select id::text from neon_auth."user"
-- where email in ('madcatlink@gmail.com', 'leonardocamilottimoreno@gmail.com')
-- on conflict do nothing;
