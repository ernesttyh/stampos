-- Synthetic records in the disposable WASM database only.
do $$
declare b uuid; other uuid; a uuid; z uuid; foreign_outlet uuid; legacy uuid; joined uuid; r jsonb; row_data record;
begin
  insert into brands(slug,name) values('outlet-report-test','Outlet reporting test') returning id into b;
  insert into brands(slug,name) values('outlet-report-other','Other brand test') returning id into other;
  insert into outlets(brand_id,name) values(b,'Alpha outlet') returning id into a;
  insert into outlets(brand_id,name) values(b,'Zeta outlet') returning id into z;
  insert into outlets(brand_id,name) values(other,'Other brand outlet') returning id into foreign_outlet;
  insert into customers(brand_id,phone,name,stamp_balance,lifetime_stamps)
    values(b,'+6590000111','Historical guest',2,2) returning id into legacy;
  insert into stamps(brand_id,customer_id,outlet_id,qty,source,created_at)
    values(b,legacy,z,1,'staff',now()),(b,legacy,a,1,'staff',now()-interval '1 day');
  select * into row_data from customer_outlet_origins(b,array[legacy]);
  assert row_data.signup_outlet_name is null and row_data.first_stamp_outlet_name='Alpha outlet', 'History is labelled as first stamp and never guessed as signup';
  assert (select signup_outlet_id is null and stamp_balance=2 and lifetime_stamps=2 from customers where id=legacy), 'History and balances preserved';
  insert into customers(brand_id,phone,name,signup_outlet_id,marketing_consent,push_subscription,telegram_chat_id)
    values(b,'+6590000112','Attributed guest',z,true,'{"endpoint":"https://example.invalid/local-only"}',12345) returning id into joined;
  insert into stamps(brand_id,customer_id,outlet_id,qty,source) values(b,joined,a,3,'staff');
  select * into row_data from customer_outlet_origins(b,array[joined]);
  assert row_data.signup_outlet_name='Zeta outlet' and row_data.first_stamp_outlet_name='Alpha outlet', 'Signup and usage outlets are independent';
  assert (select count(*)=0 from customer_outlet_origins(other,array[joined,legacy])), 'Other brand cannot resolve these customers';
  begin
    insert into customers(brand_id,phone,name,signup_outlet_id) values(b,'+6590000113','Wrong brand',foreign_outlet);
    raise exception 'Cross-brand outlet accepted';
  exception when foreign_key_violation then null;
  end;
  insert into rewards(brand_id,customer_id,type,title,status)
    values(b,joined,'stamp_card','Stamp reward','available');
  insert into rewards(brand_id,customer_id,type,title,status,redeemed_at,redeemed_outlet_id)
    select b,joined,'influencer','Creator reward','redeemed',now(),a from generate_series(1,5);
  insert into rewards(brand_id,customer_id,type,title,status,redeemed_at,redeemed_outlet_id)
    select b,joined,'manual','Manual reward','redeemed',now(),z from generate_series(1,2);
  r:=brand_stats(b);
  assert (r->>'rewards_issued')::int=8 and (r->>'rewards_redeemed')::int=7, 'Redemption numerator and denominator cover the same reward types';
  assert (r->>'reachable')::int=1, 'Several channels count the consenting guest once';
  r:=brand_outlet_stats(b);
  assert (select (value->>'signups')::int=1 from jsonb_array_elements(r) where value->>'outlet_id'=z::text), 'Attributed signup appears at the selected outlet';
  assert (select (value->>'first_stamp_members')::int=2 and (value->>'stamps_30d')::int=4 and (value->>'rewards_redeemed_30d')::int=5 from jsonb_array_elements(r) where value->>'outlet_id'=a::text), 'First stamp and actual outlet activity are counted separately';
  assert (select (value->>'signups')::int=1 from jsonb_array_elements(r) where value->>'outlet_id' is null), 'Historical unknown signups stay visible';
  assert not exists(select 1 from jsonb_array_elements(r) where value->>'outlet_id'=foreign_outlet::text), 'Report excludes other-brand outlets';
  assert not has_function_privilege('anon','public.customer_outlet_origins(uuid,uuid[])','EXECUTE'), 'Guest cannot resolve customer outlet origins';
  assert not has_function_privilege('authenticated','public.brand_outlet_stats(uuid)','EXECUTE'), 'Reports require the server brand guard';
  assert not (select prosecdef from pg_proc where oid='public.brand_outlet_stats(uuid)'::regprocedure), 'New report does not elevate database privileges';
end $$;
