-- Chengdu Bowl: the supplied physical card is the source of truth.
-- Additive only: existing stamp balances, creator rewards and redemption history remain intact.
alter table public.brands add column if not exists reward_milestones jsonb not null default '[]';
alter table public.brands add column if not exists stamp_terms text;
alter table public.brands add column if not exists reward_terms text;
alter table public.brands add constraint brands_reward_milestones_array check(jsonb_typeof(reward_milestones)='array');
alter table public.customers add column if not exists stamp_card_cycle integer not null default 0 check(stamp_card_cycle >= 0);
alter table public.rewards add column if not exists stamp_card_cycle integer check(stamp_card_cycle >= 0);
alter table public.rewards add column if not exists stamp_milestone integer check(stamp_milestone > 0);
alter table public.rewards add constraint rewards_milestone_identity unique(customer_id,stamp_card_cycle,stamp_milestone);
alter table public.rewards add constraint rewards_milestone_pair check((stamp_card_cycle is null) = (stamp_milestone is null));

create or replace function public.add_stamps(
  p_customer_id uuid, p_qty int, p_source text, p_outlet_id uuid default null,
  p_staff_id uuid default null, p_multiplier int default 1, p_note text default null,
  p_counts_as_visit boolean default true
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c customers%rowtype; b brands%rowtype;
  v_qty int := greatest(p_qty, 0) * greatest(p_multiplier, 1);
  v_balance int; v_minted int := 0; v_reward_ids uuid[] := '{}'; v_id uuid;
  v_titles text[] := '{}'; v_cycle int; v_step int; v_milestone jsonb;
begin
  select * into c from customers where id = p_customer_id for update;
  if not found then raise exception 'Customer not found'; end if;
  select * into b from brands where id = c.brand_id;
  if b.stamps_per_reward < 1 then raise exception 'Invalid stamps per reward'; end if;
  if p_outlet_id is not null and not exists (select 1 from outlets where id = p_outlet_id and brand_id = c.brand_id) then
    raise exception 'Outlet brand mismatch';
  end if;
  if p_staff_id is not null then perform assert_staff_scope(p_staff_id, c.brand_id, p_outlet_id); end if;
  if v_qty <= 0 then
    return jsonb_build_object('balance',c.stamp_balance,'added',0,'minted',0,'reward_ids','[]'::jsonb,'lifetime',c.lifetime_stamps);
  end if;
  insert into stamps(brand_id,customer_id,outlet_id,staff_id,qty,source,multiplier,note)
    values(c.brand_id,c.id,p_outlet_id,p_staff_id,v_qty,p_source,greatest(p_multiplier,1),p_note);
  v_cycle := c.stamp_card_cycle;
  if jsonb_array_length(b.reward_milestones) > 0 then
    if exists(select 1 from jsonb_array_elements(b.reward_milestones) m
      where (m->>'stamps')::int < 1 or (m->>'stamps')::int > b.stamps_per_reward
        or nullif(m->>'title','') is null) then raise exception 'Invalid reward milestones'; end if;
    v_balance := c.stamp_balance;
    for v_step in 1..v_qty loop
      v_balance := v_balance + 1;
      for v_milestone in select value from jsonb_array_elements(b.reward_milestones)
        where (value->>'stamps')::int = v_balance loop
        v_id := null;
        insert into rewards(brand_id,customer_id,type,title,expires_at,stamp_card_cycle,stamp_milestone)
          values(c.brand_id,c.id,'stamp_card',v_milestone->>'title',null,v_cycle,v_balance)
          on conflict(customer_id,stamp_card_cycle,stamp_milestone) do nothing returning id into v_id;
        if v_id is not null then
          v_minted := v_minted + 1; v_reward_ids := v_reward_ids || v_id;
          v_titles := v_titles || (v_milestone->>'title');
        end if;
      end loop;
      if v_balance >= b.stamps_per_reward then v_balance := 0; v_cycle := v_cycle + 1; end if;
    end loop;
  else
    v_balance := c.stamp_balance + v_qty;
    while v_balance >= b.stamps_per_reward loop
      v_balance := v_balance - b.stamps_per_reward;
      insert into rewards(brand_id,customer_id,type,title,expires_at)
        values(c.brand_id,c.id,'stamp_card',b.reward_name,now()+make_interval(days=>b.reward_valid_days)) returning id into v_id;
      v_minted := v_minted + 1; v_reward_ids := v_reward_ids || v_id; v_titles := v_titles || b.reward_name;
    end loop;
  end if;
  update customers set stamp_balance=v_balance,stamp_card_cycle=v_cycle,lifetime_stamps=lifetime_stamps+v_qty,
    visits=visits+case when p_counts_as_visit then 1 else 0 end,
    last_visit_at=case when p_counts_as_visit then now() else last_visit_at end,
    spin_available=case when p_source='staff' and b.spin_enabled then true else spin_available end
    where id=c.id;
  return jsonb_build_object('balance',v_balance,'added',v_qty,'minted',v_minted,
    'reward_ids',to_jsonb(v_reward_ids),'reward_titles',to_jsonb(v_titles),'lifetime',c.lifetime_stamps+v_qty);
end $$;

create or replace function public.staff_issue_stamps(
  p_customer_id uuid, p_qty int, p_outlet_id uuid, p_staff_id uuid, p_mode text default 'staff'
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c customers%rowtype; b brands%rowtype; w double_stamp_windows%rowtype;
  r jsonb; x jsonb; ref_result jsonb; bonuses jsonb := '[]';
  v_qty int; v_multiplier int := 1; v_minted int; v_ref uuid;
begin
  if p_qty is null or p_qty < 1 or p_mode not in ('staff','migration') or p_mode is null then
    raise exception 'Invalid stamp request';
  end if;
  select * into c from customers where id=p_customer_id;
  if not found then raise exception 'Customer not found'; end if;
  perform assert_staff_scope(p_staff_id,c.brand_id,p_outlet_id);
  -- Referral pairs lock in UUID order, avoiding reciprocal-referral deadlocks.
  perform id from customers where id=c.id or (id=c.referred_by and brand_id=c.brand_id) order by id for update;
  select * into c from customers where id=p_customer_id;
  select * into b from brands where id=c.brand_id;
  if p_mode='migration' then
    if c.migration_credited then raise exception 'Old card already credited for this customer'; end if;
    if b.migration_until is not null and b.migration_until < (now() at time zone b.timezone)::date then
      raise exception 'Old-card migration window has closed';
    end if;
    if b.migration_cap < 1 then raise exception 'Invalid migration cap'; end if;
    v_qty := least(p_qty,b.migration_cap);
    update customers set migration_credited=true where id=c.id;
    r := add_stamps(c.id,v_qty,'migration',p_outlet_id,p_staff_id,1,'Physical card credit',false);
    return r || jsonb_build_object('multiplier',1,'bonuses','[]'::jsonb);
  end if;
  if exists(select 1 from stamps where customer_id=c.id and source='staff' and created_at > now()-interval '20 seconds') then
    raise exception 'Just stamped — wait a moment before stamping again' using errcode='P0001';
  end if;
  if b.max_stamps_per_visit < 1 then raise exception 'Invalid visit cap'; end if;
  v_qty := least(p_qty,b.max_stamps_per_visit);
  select * into w from double_stamp_windows where brand_id=b.id and starts_at<=now() and ends_at>=now()
    and (outlet_id is null or outlet_id=p_outlet_id) order by multiplier desc limit 1;
  v_multiplier := case when jsonb_array_length(b.reward_milestones)>0 then 1 else greatest(coalesce(w.multiplier,1),1) end;
  r := add_stamps(c.id,v_qty,'staff',p_outlet_id,p_staff_id,v_multiplier,w.title,true);
  v_minted := (r->>'minted')::int;
  if b.streak_enabled and c.last_visit_at between now()-interval '14 days' and now()-interval '4 days'
    and not exists(select 1 from stamps where customer_id=c.id and source='streak' and created_at>=now()-interval '5 days') then
    x := add_stamps(c.id,1,'streak',p_outlet_id,p_staff_id,1,'Back within 2 weeks',false);
    v_minted := v_minted+(x->>'minted')::int;
    bonuses := bonuses || jsonb_build_array(jsonb_build_object('source','streak','qty',1,'label','Streak bonus — back within 2 weeks'));
  end if;
  if b.referral_enabled and c.referred_by is not null and not c.referral_rewarded and c.referred_by<>c.id then
    select id into v_ref from customers where id=c.referred_by and brand_id=c.brand_id;
    if v_ref is not null then
      update customers set referral_rewarded=true where id=c.id;
      x := add_stamps(c.id,1,'referral',p_outlet_id,p_staff_id,1,'Welcome via friend',false);
      v_minted := v_minted+(x->>'minted')::int;
      ref_result := add_stamps(v_ref,1,'referral',null,null,1,'Friend referral',false);
      bonuses := bonuses || jsonb_build_array(jsonb_build_object('source','referral','qty',1,'label','Friend bonus'));
    end if;
  end if;
  select * into c from customers where id=p_customer_id;
  return r || jsonb_build_object('balance',c.stamp_balance,'lifetime',c.lifetime_stamps,
    'minted',v_minted,'multiplier',v_multiplier,'bonuses',bonuses,'referrer_id',v_ref,'referrer_result',ref_result);
end $$;


-- For physical cards, staff record which milestone rewards have already been used.
-- Do not guess how to merge a partly-used paper card into an in-progress digital card.
create or replace function public.staff_transfer_physical_card(
  p_customer_id uuid,p_qty int,p_outlet_id uuid,p_staff_id uuid,p_claimed int[] default '{}'
) returns jsonb language plpgsql security definer set search_path=public as $$
declare c customers%rowtype; b brands%rowtype; m jsonb; r jsonb;
begin
  select * into c from customers where id=p_customer_id for update;
  if not found then raise exception 'Customer not found'; end if;
  perform assert_staff_scope(p_staff_id,c.brand_id,p_outlet_id);
  select * into b from brands where id=c.brand_id;
  if jsonb_array_length(b.reward_milestones)=0 then raise exception 'Not a milestone stamp card'; end if;
  if c.migration_credited then raise exception 'Old card already credited for this customer'; end if;
  if c.stamp_balance<>0 then raise exception 'Manager review needed: this member already has digital stamps. Do not transfer the paper card twice.'; end if;
  if p_qty is null or p_qty<1 or p_qty>b.migration_cap then raise exception 'Invalid physical card stamp count'; end if;
  if p_claimed is null or exists(select 1 from unnest(p_claimed) n where n is null or n>p_qty
    or not exists(select 1 from jsonb_array_elements(b.reward_milestones) x where (x->>'stamps')::int=n)) then
    raise exception 'Only reached milestone rewards can be marked used';
  end if;
  for m in select value from jsonb_array_elements(b.reward_milestones) where (value->>'stamps')::int=any(p_claimed) loop
    insert into rewards(brand_id,customer_id,type,title,status,unlock_condition,stamp_card_cycle,stamp_milestone,redeemed_at,redeemed_outlet_id,redeemed_staff_id)
      values(c.brand_id,c.id,'stamp_card',m->>'title','redeemed','Already used on physical card; recorded at transfer',c.stamp_card_cycle,(m->>'stamps')::int,now(),p_outlet_id,p_staff_id)
      on conflict(customer_id,stamp_card_cycle,stamp_milestone) do nothing;
  end loop;
  r := staff_issue_stamps(c.id,p_qty,p_outlet_id,p_staff_id,'migration');
  insert into events(brand_id,customer_id,type,meta) values(c.brand_id,c.id,'physical_card_transfer',
    jsonb_build_object('stamps',p_qty,'claimed_milestones',p_claimed,'staff_id',p_staff_id));
  return r;
end $$;
revoke all on function public.staff_transfer_physical_card(uuid,int,uuid,uuid,int[]) from public,anon,authenticated;
grant execute on function public.staff_transfer_physical_card(uuid,int,uuid,uuid,int[]) to service_role;

update public.brands set
  stamps_per_reward=12, max_stamps_per_visit=12, reward_name='50% off one bowl', stamp_label='Rice Bowl or Noodle Bowl',
  reward_milestones='[
    {"stamps":3,"title":"10% off one bowl","label":"10% off","description":"For one Rice Bowl or Noodle Bowl"},
    {"stamps":6,"title":"Free standard side","label":"Free side","description":"Standard side worth S$1.80"},
    {"stamps":9,"title":"Free drink","label":"Free drink","description":"Drink worth S$1.90"},
    {"stamps":12,"title":"50% off one bowl","label":"50% off","description":"For one Rice Bowl or Noodle Bowl"}
  ]'::jsonb,
  stamp_terms='Earn one stamp for each Rice Bowl or Noodle Bowl purchased. Dine-in or offline pick-up only at Ocean Financial Centre, Marina One and IOI Central Boulevard.',
  reward_terms='Rewards cannot be combined with other promotions, vouchers or set deals. Bowl discounts apply to one bowl; the free standard side is worth S$1.80 and the free drink is worth S$1.90.',
  migration_until='2027-02-28', migration_cap=12,
  spin_enabled=false,streak_enabled=false,referral_enabled=false,install_bonus_enabled=false,birthday_reward_enabled=false,
  tiers='[{"name":"Member","min":0,"perk":"Rewards at 3, 6, 9 and 12 stamps"}]'::jsonb
where slug='chengdu-bowl';

-- Honour progress already held on the digital card: grant each reached milestone once.
-- Historical full-card/free-bowl rewards have NULL milestone identity and are not changed.
insert into public.rewards(brand_id,customer_id,type,title,stamp_card_cycle,stamp_milestone)
select b.id,c.id,'stamp_card',m->>'title',c.stamp_card_cycle,(m->>'stamps')::int
from public.brands b join public.customers c on c.brand_id=b.id
cross join lateral jsonb_array_elements(b.reward_milestones) m
where b.slug='chengdu-bowl' and (m->>'stamps')::int<=c.stamp_balance
on conflict(customer_id,stamp_card_cycle,stamp_milestone) do nothing;

-- Audiences and dashboard counts follow the next reward milestone.
create or replace function public.stamp_reward_distance(p_balance int,p_total int,p_milestones jsonb)
returns int language sql immutable set search_path=public as $$
 select coalesce((select min((m->>'stamps')::int)-p_balance from jsonb_array_elements(p_milestones) m
 where (m->>'stamps')::int>p_balance),p_total-p_balance)
$$;
revoke all on function public.stamp_reward_distance(int,int,jsonb) from public,anon,authenticated;
grant execute on function public.stamp_reward_distance(int,int,jsonb) to service_role;

create or replace function brand_stats(p_brand_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with
  cust as (select * from customers where brand_id = p_brand_id),
  st   as (select * from stamps where brand_id = p_brand_id),
  rw   as (select * from rewards where brand_id = p_brand_id)
  select jsonb_build_object(
    'customers',        (select count(*) from cust),
    'signups_7d',       (select count(*) from cust where created_at > now() - interval '7 days'),
    'signups_30d',      (select count(*) from cust where created_at > now() - interval '30 days'),
    'active_30d',       (select count(*) from cust where last_visit_at > now() - interval '30 days'),
    'returning_30d',    (select count(*) from cust where visits >= 2 and last_visit_at > now() - interval '30 days'),
    'stamps_today',     (select coalesce(sum(qty),0) from st where created_at > date_trunc('day', now() at time zone 'Asia/Singapore') at time zone 'Asia/Singapore'),
    'stamps_7d',        (select coalesce(sum(qty),0) from st where created_at > now() - interval '7 days'),
    'stamps_30d',       (select coalesce(sum(qty),0) from st where created_at > now() - interval '30 days'),
    'rewards_issued',   (select count(*) from rw where type = 'stamp_card'),
    'rewards_redeemed', (select count(*) from rw where status = 'redeemed'),
    'rewards_open',     (select count(*) from rw where status = 'available'),
    'push_opt_in',      (select count(*) from cust where push_subscription is not null),
    'telegram_linked',  (select count(*) from cust where telegram_chat_id is not null),
    'installed',        (select count(*) from cust where installed_at is not null),
    'influencers',      (select count(*) from cust where kind = 'influencer'),
    'near_reward',      (select count(*) from cust c join brands b on b.id = c.brand_id where stamp_reward_distance(c.stamp_balance,b.stamps_per_reward,b.reward_milestones) between 1 and 2),
    'lapsed_14',        (select count(*) from cust where last_visit_at < now() - interval '14 days'),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'stamps', coalesce(s.qty,0), 'signups', coalesce(c.n,0)) order by d), '[]'::jsonb)
      from generate_series((now() at time zone 'Asia/Singapore')::date - 29, (now() at time zone 'Asia/Singapore')::date, '1 day') d
      left join (select (created_at at time zone 'Asia/Singapore')::date dd, sum(qty) qty from st group by 1) s on s.dd = d::date
      left join (select (created_at at time zone 'Asia/Singapore')::date dd, count(*) n from cust group by 1) c on c.dd = d::date
    )
  );
$$;

create or replace function public.messaging_start_campaign(p_campaign_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c campaigns%rowtype; b brands%rowtype;
begin
  select * into c from campaigns where id = p_campaign_id for update;
  if not found then raise exception 'Campaign not found'; end if;
  if c.status = 'draft' then
    select * into strict b from brands where id = c.brand_id;
    if c.bonus_stamps < 0 or c.bonus_stamps > 5 then raise exception 'Invalid campaign bonus'; end if;
    insert into messaging_campaign_recipients(campaign_id, customer_id)
    select c.id, u.id from customers u where u.brand_id = c.brand_id and u.marketing_consent
      and (u.push_subscription is not null or u.telegram_chat_id is not null or u.whatsapp_opt_in)
      and case c.segment
        when 'all' then true
        when 'near_reward' then stamp_reward_distance(u.stamp_balance,b.stamps_per_reward,b.reward_milestones) between 1 and 2
        when 'lapsed_14' then u.last_visit_at < now() - interval '14 days'
        when 'lapsed_30' then u.last_visit_at < now() - interval '30 days'
        when 'influencers' then u.kind = 'influencer'
        when 'push_only' then u.push_subscription is not null
        when 'telegram_only' then u.telegram_chat_id is not null
        else false end;
    update campaigns set status = 'sending', audience = (select count(*) from messaging_campaign_recipients where campaign_id = c.id)
      where id = c.id returning * into c;
  end if;
  return to_jsonb(c);
end $$;
