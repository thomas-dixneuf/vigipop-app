-- vigiPop — 0030 : un seul numéro SMS pour toutes les communes (docs/SMS.md)
-- À coller dans Supabase → SQL Editor → Run, après 0029_message_preparation.sql.
--
-- L'app écrit « VIGIPOP <commune> réf. VG-1234 code 1a2b3c4d » : le code (fin de l'identifiant de la commune) dit à quelle
-- mairie remettre la demande. Appelées seulement par la fonction serveur « recevoir-sms » (clé de service).

create function public.commune_du_sms(p_texte text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_code text := lower(substring(p_texte from '(?i)réf\.?\s*VG-\d+\s+code\s+([0-9a-f]{8})'));
  v_nom text := lower(trim(substring(p_texte from '(?i)^\s*VIGIPOP\s+(.+?)\s+réf')));
  v_ids uuid[];
begin
  if v_code is not null then
    select array_agg(id) into v_ids from public.communes where right(id::text, 8) = v_code;
  end if;
  -- Sans code (app pas à jour) : le nom, seulement s'il désigne une seule commune
  if v_ids is null and v_nom is not null then
    select array_agg(id) into v_ids from public.communes where lower(trim(nom)) = v_nom;
  end if;
  -- Jamais au hasard : une demande remise à la mauvaise mairie serait perdue pour la bonne
  return case when cardinality(v_ids) = 1 then v_ids[1] end;
end;
$$;
revoke execute on function public.commune_du_sms(text) from public, anon, authenticated;

-- SMS dont la commune n'est pas reconnue : gardés 30 jours pour l'équipe vigiPop, lisibles seulement dans Supabase
create table public.sms_non_attribues (
  id uuid primary key default gen_random_uuid(),
  numero text not null default '',
  message text not null,
  created_at timestamptz not null default now()
);
alter table public.sms_non_attribues enable row level security;
revoke all on public.sms_non_attribues from anon, authenticated;

create function public.garder_sms_non_attribue(p_numero text, p_message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.sms_non_attribues where created_at < now() - interval '30 days';
  insert into public.sms_non_attribues (numero, message) values (left(coalesce(p_numero, ''), 20), left(p_message, 1600));
end;
$$;
revoke execute on function public.garder_sms_non_attribue(text, text) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.commune_du_sms(text), public.garder_sms_non_attribue(text, text) to service_role;
  end if;
end $$;
