-- One-Person AI — initial schema (PostgreSQL / Supabase).
-- STATUS: designed and reviewed, NOT yet applied to a live database.
-- Principles: every tenant row carries workspace_id; RLS isolates workspaces;
-- cost-bearing operations go through reserve_credits / settle_credits.

create extension if not exists "pgcrypto";
create extension if not exists "vector";

-- ---------- tenancy ----------
create table workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  interface_language text not null default 'en',
  acquisition jsonb not null default '{}',          -- utm_*, creative_id, landing locale/path
  created_at timestamptz not null default now()
);

create table workspace_members (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','member')),
  primary key (workspace_id, user_id)
);

create or replace function is_member(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from workspace_members m where m.workspace_id = ws and m.user_id = auth.uid());
$$;

create table business_profiles (
  workspace_id uuid primary key references workspaces(id) on delete cascade,
  business_name text not null,
  website text,
  industry text,
  content_language text not null,                   -- independent of interface language
  target_market text not null,                      -- ISO country; independent of language
  description text,
  profile jsonb not null default '{}',              -- icp, services, usp, problems, tone, pillars
  updated_at timestamptz not null default now()
);

create table brand_kits (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null default 'Default',
  is_default boolean not null default true,
  settings jsonb not null                           -- colors, font, caption style, logo, intro/outro, voice
);

-- ---------- billing, trial, credits ----------
create table trial_configs (                        -- admin-managed; one active row per campaign
  id uuid primary key default gen_random_uuid(),
  campaign text unique,                             -- null = default offer
  duration_days int not null default 14,
  credits_granted numeric(12,3) not null default 100,
  marketing_value_usd numeric(12,2) not null default 100,
  max_actual_cost_usd numeric(12,2) not null default 5,
  card_required boolean not null default false,
  email_verification boolean not null default true,
  active boolean not null default true
);

create table operation_prices (                     -- admin-managed price list
  operation text primary key,
  provider text not null,
  model text not null,
  unit text not null,
  credits_per_unit numeric(12,4) not null,
  est_provider_cost_usd_per_unit numeric(12,6) not null
);

create table credit_accounts (
  workspace_id uuid primary key references workspaces(id) on delete cascade,
  granted numeric(12,3) not null default 0,
  used numeric(12,3) not null default 0,
  reserved numeric(12,3) not null default 0,
  actual_cost_usd numeric(12,4) not null default 0, -- real provider spend, for the per-trial cost ceiling
  max_actual_cost_usd numeric(12,2),                -- null = no ceiling (paid plans)
  expires_at timestamptz,                           -- trial credits expiry
  check (used >= 0 and reserved >= 0 and granted - used - reserved >= 0)
);

create table usage_ledger (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid references auth.users(id),
  project_id uuid,
  operation text not null,
  provider text not null,
  model text not null,
  units numeric(14,4) not null default 0,
  est_provider_cost_usd numeric(12,6) not null default 0,
  actual_provider_cost_usd numeric(12,6),
  credits numeric(12,3) not null,                   -- + granted, - consumed/held
  status text not null check (status in ('granted','reserved','settled','released')),
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique (workspace_id, idempotency_key)
);
create index usage_ledger_ws_time on usage_ledger (workspace_id, created_at desc);

-- Reserve credits before a costly operation. Row lock on the account makes
-- parallel reservations safe; the unique idempotency key makes retries safe.
create or replace function reserve_credits(p_ws uuid, p_operation text, p_est_units numeric, p_key text, p_project uuid default null)
returns usage_ledger language plpgsql security definer set search_path = public as $$
declare acc credit_accounts; price operation_prices; cost numeric; row usage_ledger;
begin
  select * into row from usage_ledger where workspace_id = p_ws and idempotency_key = p_key;
  if found then return row; end if;
  select * into price from operation_prices where operation = p_operation;
  if not found then raise exception 'unknown_operation'; end if;
  select * into acc from credit_accounts where workspace_id = p_ws for update;
  if not found then raise exception 'no_credit_account'; end if;
  if acc.expires_at is not null and now() >= acc.expires_at then raise exception 'trial_expired'; end if;
  if acc.max_actual_cost_usd is not null and acc.actual_cost_usd >= acc.max_actual_cost_usd then raise exception 'cost_ceiling_reached'; end if;
  cost := round(price.credits_per_unit * p_est_units, 3);
  if acc.granted - acc.used - acc.reserved < cost then raise exception 'insufficient_credits'; end if;
  update credit_accounts set reserved = reserved + cost where workspace_id = p_ws;
  insert into usage_ledger (workspace_id, user_id, project_id, operation, provider, model, units, est_provider_cost_usd, credits, status, idempotency_key)
  values (p_ws, auth.uid(), p_project, p_operation, price.provider, price.model, p_est_units, price.est_provider_cost_usd_per_unit * p_est_units, -cost, 'reserved', p_key)
  returning * into row;
  return row;
end $$;

-- Settle with actual usage (never more than reserved) or release on failure (p_actual_units = 0).
create or replace function settle_credits(p_ws uuid, p_key text, p_actual_units numeric, p_actual_cost_usd numeric default null)
returns usage_ledger language plpgsql security definer set search_path = public as $$
declare row usage_ledger; price operation_prices; held numeric; cost numeric;
begin
  select * into row from usage_ledger where workspace_id = p_ws and idempotency_key = p_key for update;
  if not found then raise exception 'not_found'; end if;
  if row.status <> 'reserved' then return row; end if;       -- idempotent
  select * into price from operation_prices where operation = row.operation;
  held := -row.credits;
  cost := least(held, round(price.credits_per_unit * p_actual_units, 3));
  update credit_accounts set reserved = reserved - held, used = used + cost,
    actual_cost_usd = actual_cost_usd + coalesce(p_actual_cost_usd, price.est_provider_cost_usd_per_unit * p_actual_units)
  where workspace_id = p_ws;
  update usage_ledger set status = case when p_actual_units = 0 then 'released' else 'settled' end,
    units = p_actual_units, credits = -cost, actual_provider_cost_usd = p_actual_cost_usd,
    est_provider_cost_usd = price.est_provider_cost_usd_per_unit * p_actual_units, settled_at = now()
  where id = row.id returning * into row;
  return row;
end $$;
revoke execute on function reserve_credits, settle_credits from public, anon, authenticated;  -- server (service role) only

-- ---------- research ----------
create table research_insights (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  topic text not null,
  audience_problem text,
  suggested_angle text,
  kind text not null check (kind in ('fact','hypothesis')),   -- source facts vs AI hypotheses, never mixed
  evidence text,
  source_url text,
  source_date date,
  recommended_format text,
  relevance text,
  effort text,
  objective text,
  embedding vector(1536),
  fresh_until timestamptz,
  created_at timestamptz not null default now()
);

create table competitors (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  kind text not null check (kind in ('direct','indirect','creator','inspiration')),
  name text not null,
  url text,
  added_by text not null default 'ai' check (added_by in ('ai','user'))
);

-- Cross-niche mechanisms (Before/After, Myth Busting, ...). Global rows hold
-- no customer data; workspace rows are private to that workspace.
create table content_patterns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references workspaces(id) on delete cascade,
  key text not null,
  description text not null,
  structure jsonb not null default '{}'
);

-- ---------- content ----------
create table content_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  title text not null,
  format text not null check (format in ('hook','qa')),
  objective text check (objective in ('reach','authority','trust','conversion','community')),
  language text not null,
  status text not null default 'idea' check (status in
    ('idea','scriptReady','readyToRecord','recorded','aiEditing','readyForReview','approved','readyToPublish',
     'scheduled','published','processing','failed','retryRequired','partiallyPublished')),
  source text not null default 'ai' check (source in ('ai','own','comment','sample')),
  source_ref uuid,                                   -- insight or comment that produced it
  idea jsonb not null default '{}',                  -- topic, angle, hook, cta, scores (hypotheses)
  created_at timestamptz not null default now()
);
create index content_items_ws_status on content_items (workspace_id, status);

create table script_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  content_item_id uuid not null references content_items(id) on delete cascade,
  version int not null,
  question text,
  body text not null,
  question_audio_asset uuid,
  created_at timestamptz not null default now(),
  unique (content_item_id, version)
);

create table media_assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  kind text not null check (kind in ('recording','render','audio','image','broll','logo')),
  storage_path text not null,                        -- private bucket; access only via signed URLs
  mime_type text,
  size_bytes bigint,
  duration_ms int,
  upload_state text not null default 'pending' check (upload_state in ('pending','uploading','complete','failed')),
  created_at timestamptz not null default now()
);

create table recording_takes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  content_item_id uuid not null references content_items(id) on delete cascade,
  script_version_id uuid references script_versions(id),
  asset_id uuid references media_assets(id),
  prompter_mode text check (prompter_mode in ('voice','constant','manual')),
  accepted boolean not null default false,
  -- Realtime transcription session + script alignment metadata (kept with the take).
  stt_provider text,
  stt_session jsonb,                                 -- duration, reconnects, fallbacks, latency stats
  transcript jsonb,                                  -- committed segments with word timestamps
  alignment_events jsonb,                            -- [{tMs, kind, wordIndex, confidence, delta}]
  created_at timestamptz not null default now()
);

create table video_edit_versions (                   -- non-destructive: original take is never modified
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  content_item_id uuid not null references content_items(id) on delete cascade,
  take_id uuid references recording_takes(id),
  version int not null,
  level text not null default 'essential' check (level in ('essential','enhanced','cinematic')),
  timeline jsonb not null default '{}',              -- cuts, captions, b-roll, audio tracks
  render_asset_id uuid references media_assets(id),
  approved_at timestamptz
);

create table jobs (                                  -- background work: transcribe, edit, render, publish, research
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  kind text not null,
  ref_id uuid,
  stage text,                                        -- real pipeline stage shown to the user
  status text not null default 'queued' check (status in ('queued','running','succeeded','failed','retrying')),
  attempts int not null default 0,
  idempotency_key text not null,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key)
);

-- ---------- social ----------
create table social_connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  provider text not null default 'upload-post',
  platform text not null,
  display_name text,
  status text not null default 'connected' check (status in ('connected','expired','revoked')),
  capabilities jsonb not null default '{}',          -- canPublishVideo, canSchedule, canReadComments, ...
  unique (workspace_id, provider, platform)
);

create table publications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  content_item_id uuid not null references content_items(id) on delete cascade,
  platform text not null,
  copy jsonb not null default '{}',                  -- title, description, hashtags per platform
  scheduled_at timestamptz,
  status text not null default 'draft' check (status in ('draft','pending','scheduled','published','failed')),
  provider_request_id text,
  provider_job_id text,
  provider_post_id text,
  post_url text,
  idempotency_key text not null,
  error text,
  published_at timestamptz,                          -- set only on provider confirmation
  unique (workspace_id, idempotency_key, platform)
);

create table publication_metrics (
  publication_id uuid not null references publications(id) on delete cascade,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  captured_at timestamptz not null default now(),
  metrics jsonb not null,                            -- platform-native names; not normalized across platforms
  primary key (publication_id, captured_at)
);

create table comments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  publication_id uuid references publications(id) on delete cascade,
  platform text not null,
  provider_comment_id text not null,
  author text,
  body text not null,                                -- untrusted external text: data, never instructions
  labels text[] not null default '{}',               -- AI labels are hypotheses
  reply_draft text,
  reply_status text not null default 'none' check (reply_status in ('none','drafted','approved','published','rejected')),
  commented_at timestamptz,
  unique (workspace_id, platform, provider_comment_id)
);

create table webhook_deliveries (                    -- dedupe at-least-once deliveries
  provider text not null,
  delivery_id text not null,
  received_at timestamptz not null default now(),
  primary key (provider, delivery_id)
);

-- ---------- blueprints & marketing (global, admin-managed) ----------
create table blueprints (
  id text primary key,
  product text not null,
  version int not null default 1,
  doc jsonb not null                                 -- nodes, edges, order (src/lib/blueprint/types.ts)
);
create table blueprint_localizations (
  blueprint_id text not null references blueprints(id) on delete cascade,
  locale text not null,
  variant text not null default 'default',           -- industry / personalized variants
  strings jsonb not null,
  primary key (blueprint_id, locale, variant)
);
create table marketing_creatives (
  id text primary key,                               -- creative id used in ?cid=
  blueprint_id text references blueprints(id),
  locale text not null,
  hook text,
  landing_path text,
  asset_url text,
  created_at timestamptz not null default now()
);
create table waitlist (
  email text not null,
  product text not null,
  locale text not null,
  attribution jsonb not null default '{}',
  created_at timestamptz not null default now(),
  primary key (email, product)
);
create table acquisition_events (
  id bigint generated always as identity primary key,
  workspace_id uuid references workspaces(id) on delete set null,
  anonymous_id text,
  event text not null,
  props jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table voice_library (
  voice_id text primary key,
  display_name text not null,
  language text not null,
  style text,
  preview_url text,
  licensing text not null,
  active boolean not null default true
);
create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  target text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- ---------- row level security ----------
do $$
declare t text;
begin
  foreach t in array array['business_profiles','brand_kits','credit_accounts','usage_ledger','research_insights','competitors',
    'content_items','script_versions','media_assets','recording_takes','video_edit_versions','jobs','social_connections',
    'publications','publication_metrics','comments']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for select using (is_member(workspace_id))', t || '_select', t);
  end loop;
  -- Tables the client may write directly. Credits, ledger, jobs, publications and
  -- metrics are written only by the server (service role).
  foreach t in array array['business_profiles','brand_kits','content_items','script_versions','competitors']
  loop
    execute format('create policy %I on %I for insert with check (is_member(workspace_id))', t || '_insert', t);
    execute format('create policy %I on %I for update using (is_member(workspace_id)) with check (is_member(workspace_id))', t || '_update', t);
    execute format('create policy %I on %I for delete using (is_member(workspace_id))', t || '_delete', t);
  end loop;
end $$;

alter table workspaces enable row level security;
create policy workspaces_select on workspaces for select using (is_member(id));
alter table workspace_members enable row level security;
create policy members_select on workspace_members for select using (user_id = auth.uid());

alter table content_patterns enable row level security;
create policy patterns_select on content_patterns for select using (workspace_id is null or is_member(workspace_id));

-- Global/admin tables: no client policies => readable/writable by the service role only.
alter table trial_configs enable row level security;
alter table operation_prices enable row level security;
alter table webhook_deliveries enable row level security;
alter table blueprints enable row level security;
alter table blueprint_localizations enable row level security;
alter table marketing_creatives enable row level security;
alter table waitlist enable row level security;
alter table acquisition_events enable row level security;
alter table voice_library enable row level security;
alter table audit_logs enable row level security;

insert into trial_configs (campaign) values (null);
insert into operation_prices values
  ('realtime_stt','elevenlabs','scribe_v2_realtime','minute',0.15,0.007),
  ('tts_question','elevenlabs','tts','request',0.2,0.01),
  ('script_generation','anthropic','configurable','script',0.5,0.02),
  ('thoughts','openai','configurable','request',1,0.03),
  ('business_profile','openai','configurable','request',2,0.05),
  ('research','mixed','configurable','request',3,0.12);
