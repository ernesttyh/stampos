-- Record an outlet only when supplied at registration. Historical customers stay unassigned.
alter table public.customers add column if not exists signup_outlet_id uuid;
create unique index if not exists outlets_brand_id_id_unique on public.outlets(brand_id,id);
do $$ begin
  if not exists(select 1 from pg_constraint where conrelid='public.customers'::regclass and conname='customers_signup_outlet_brand_fkey') then
    alter table public.customers add constraint customers_signup_outlet_brand_fkey
      foreign key(brand_id,signup_outlet_id) references public.outlets(brand_id,id);
  end if;
end $$;
create index if not exists customers_brand_signup_outlet_idx on public.customers(brand_id,signup_outlet_id);
comment on column public.customers.signup_outlet_id is 'Outlet selected or carried by the QR at initial registration. NULL means not recorded; never inferred from later staff activity.';

create or replace function public.customer_outlet_origins(p_brand_id uuid,p_customer_ids uuid[])
returns table(customer_id uuid,signup_outlet_name text,first_stamp_outlet_name text)
language sql stable security invoker set search_path=public as $$
  select c.id,o.name,first_outlet.name
  from public.customers c
  left join public.outlets o on o.id=c.signup_outlet_id and o.brand_id=c.brand_id
  left join lateral (
    select recorded.name from public.stamps s
    join public.outlets recorded on recorded.id=s.outlet_id and recorded.brand_id=s.brand_id
    where s.brand_id=c.brand_id and s.customer_id=c.id
    order by s.created_at,s.id limit 1
  ) first_outlet on true
  where c.brand_id=p_brand_id and c.id=any(p_customer_ids)
$$;
revoke all on function public.customer_outlet_origins(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.customer_outlet_origins(uuid,uuid[]) to service_role;

create or replace function public.brand_outlet_stats(p_brand_id uuid) returns jsonb
language sql stable security invoker set search_path=public as $$
  with cust as (select * from public.customers where brand_id=p_brand_id),
  st as (select * from public.stamps where brand_id=p_brand_id),
  rw as (select * from public.rewards where brand_id=p_brand_id),
  first_stamp as (
    select distinct on(customer_id) customer_id,outlet_id from st where outlet_id is not null
    order by customer_id,created_at,id
  ),
  locations as (
    select id,name,active from public.outlets where brand_id=p_brand_id
    union all select null::uuid,'Not recorded',false
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'outlet_id',l.id,'outlet_name',l.name,'active',l.active,
    'signups',(select count(*) from cust c where c.signup_outlet_id is not distinct from l.id),
    'first_stamp_members',(select count(*) from first_stamp s where s.outlet_id=l.id),
    'stamps_30d',(select coalesce(sum(qty),0) from st s where s.outlet_id is not distinct from l.id and s.created_at>now()-interval '30 days'),
    'rewards_redeemed_30d',(select count(*) from rw r where r.status='redeemed' and r.redeemed_outlet_id is not distinct from l.id and r.redeemed_at>now()-interval '30 days')
  ) order by l.id is null,l.active desc,l.name),'[]'::jsonb) from locations l
$$;
revoke all on function public.brand_outlet_stats(uuid) from public,anon,authenticated;
grant execute on function public.brand_outlet_stats(uuid) to service_role;

-- Both sides of redemption use all issued rewards, including creator/manual rewards.
-- Reachability counts consenting customers once even when they have several channels.
create or replace function public.brand_stats(p_brand_id uuid) returns jsonb
language sql stable security invoker set search_path=public as $$
  with cust as (select * from public.customers where brand_id=p_brand_id),
  st as (select * from public.stamps where brand_id=p_brand_id),
  rw as (select * from public.rewards where brand_id=p_brand_id)
  select jsonb_build_object(
    'customers',(select count(*) from cust),
    'signups_7d',(select count(*) from cust where created_at>now()-interval '7 days'),
    'signups_30d',(select count(*) from cust where created_at>now()-interval '30 days'),
    'active_30d',(select count(*) from cust where last_visit_at>now()-interval '30 days'),
    'returning_30d',(select count(*) from cust where visits>=2 and last_visit_at>now()-interval '30 days'),
    'stamps_today',(select coalesce(sum(qty),0) from st where created_at>date_trunc('day',now() at time zone 'Asia/Singapore') at time zone 'Asia/Singapore'),
    'stamps_7d',(select coalesce(sum(qty),0) from st where created_at>now()-interval '7 days'),
    'stamps_30d',(select coalesce(sum(qty),0) from st where created_at>now()-interval '30 days'),
    'rewards_issued',(select count(*) from rw),
    'rewards_redeemed',(select count(*) from rw where status='redeemed'),
    'rewards_open',(select count(*) from rw where status='available'),
    'push_opt_in',(select count(*) from cust where push_subscription is not null),
    'telegram_linked',(select count(*) from cust where telegram_chat_id is not null),
    'reachable',(select count(*) from cust where marketing_consent and (push_subscription is not null or telegram_chat_id is not null or whatsapp_opt_in)),
    'installed',(select count(*) from cust where installed_at is not null),
    'influencers',(select count(*) from cust where kind='influencer'),
    'near_reward',(select count(*) from cust c join public.brands b on b.id=c.brand_id where public.stamp_reward_distance(c.stamp_balance,b.stamps_per_reward,b.reward_milestones) between 1 and 2),
    'lapsed_14',(select count(*) from cust where last_visit_at<now()-interval '14 days'),
    'daily',(
      select coalesce(jsonb_agg(jsonb_build_object('day',d::date,'stamps',coalesce(s.qty,0),'signups',coalesce(c.n,0)) order by d),'[]'::jsonb)
      from generate_series((now() at time zone 'Asia/Singapore')::date-29,(now() at time zone 'Asia/Singapore')::date,'1 day') d
      left join (select (created_at at time zone 'Asia/Singapore')::date dd,sum(qty) qty from st group by 1) s on s.dd=d::date
      left join (select (created_at at time zone 'Asia/Singapore')::date dd,count(*) n from cust group by 1) c on c.dd=d::date
    )
  )
$$;
revoke all on function public.brand_stats(uuid) from public,anon,authenticated;
grant execute on function public.brand_stats(uuid) to service_role;
