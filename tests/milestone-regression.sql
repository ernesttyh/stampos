-- Isolated database only. Schema + migration are loaded by the test harness.
do $$
declare b brands%rowtype; c customers%rowtype; other uuid; o uuid; s uuid; r jsonb; code text; transfer uuid; count_before int;
begin
  select * into b from brands where slug='chengdu-bowl';
  assert b.stamps_per_reward=12 and b.migration_until='2027-02-28', '12 stamps and February cutoff';
  assert not b.spin_enabled and not b.streak_enabled and not b.referral_enabled and not b.install_bonus_enabled, 'No extra stamps';
  select * into c from customers where name='Existing progress';
  assert c.stamp_balance=8 and c.lifetime_stamps=8, 'Existing progress preserved';
  assert (select count(*)=2 from rewards where customer_id=c.id and stamp_milestone in (3,6) and expires_at is null), 'Earned milestones backfilled once without adding expiry';
  insert into outlets(brand_id,name) values(b.id,'Test outlet') returning id into o;
  insert into staff(brand_id,outlet_id,name,pin_hash) values(b.id,o,'Test staff','not-a-login') returning id into s;
  insert into customers(brand_id,phone,name) values(b.id,'+6590000002','Milestone test') returning * into c;
  r:=add_stamps(c.id,2,'staff',o,s);
  assert (r->>'minted')::int=0 and (r->>'balance')::int=2, 'No reward before stamp 3';
  r:=add_stamps(c.id,1,'staff',o,s);
  assert (r->>'minted')::int=1 and (r->>'balance')::int=3 and r->'reward_titles'->>0='10% off one bowl', '3: 10% off without reset';
  r:=add_stamps(c.id,3,'staff',o,s);
  assert r->'reward_titles'->>0='Free standard side' and (r->>'balance')::int=6, '6: side without reset';
  r:=add_stamps(c.id,3,'staff',o,s);
  assert r->'reward_titles'->>0='Free drink' and (r->>'balance')::int=9, '9: drink without reset';
  r:=add_stamps(c.id,3,'staff',o,s);
  assert r->'reward_titles'->>0='50% off one bowl' and (r->>'balance')::int=0, '12: 50% off and reset';
  assert (select stamp_card_cycle=1 and lifetime_stamps=12 from customers where id=c.id), 'Cycle increments with lifetime retained';
  select count(*) into count_before from rewards where customer_id=c.id;
  assert count_before=4, 'Four rewards per full card';
  select rewards.code into code from rewards where customer_id=c.id and stamp_milestone=3;
  r:=redeem_reward(code,o,s); assert (r->>'ok')::boolean, 'First redemption succeeds';
  r:=redeem_reward(code,o,s); assert not (r->>'ok')::boolean, 'Repeat redemption is rejected';
  r:=add_stamps(c.id,15,'admin',o,s);
  assert (r->>'balance')::int=3 and (r->>'minted')::int=5, 'Multiple-cycle / multiple-milestone batch';
  assert (select count(*)=9 from rewards where customer_id=c.id), 'Exactly once per cycle and milestone';
  assert (select count(*)=0 from rewards where customer_id=c.id and expires_at is not null), 'Physical-card milestones have no unapproved expiry';
  insert into customers(brand_id,phone,name) values(b.id,'+6590000007','Purchase rules test') returning * into c;
  insert into double_stamp_windows(brand_id,title,starts_at,ends_at,multiplier)
    values(b.id,'Test extra stamps',now()-interval '1 hour',now()+interval '1 hour',2);
  r:=staff_issue_stamps(c.id,12,o,s,'staff');
  assert (r->>'added')::int=12 and (r->>'multiplier')::int=1 and (r->>'minted')::int=4, 'One stamp per purchased bowl, including a full card in one purchase';
  begin
    perform staff_issue_stamps(c.id,12,o,s,'staff');
    raise exception 'Immediate repeat stamp was accepted';
  exception when others then
    if sqlerrm not like 'Just stamped%' then raise; end if;
  end;
  select id into other from brands where slug='mala-test';
  insert into customers(brand_id,phone,name) values(other,'+6590000003','Other brand') returning * into c;
  r:=add_stamps(c.id,10,'admin');
  assert (r->>'minted')::int=1 and (r->>'balance')::int=0, 'Other brand still awards at 10';
  assert (select title='Free bowl' and expires_at>now() from rewards where customer_id=c.id), 'Other brand reward and expiry unchanged';
  insert into customers(brand_id,phone,name) values(b.id,'+6590000004','Paper test') returning id into transfer;
  r:=staff_transfer_physical_card(transfer,12,o,s,array[3,6]);
  assert (r->>'minted')::int=2 and (r->>'balance')::int=0, 'Transfer grants only unused paper rewards';
  assert (select count(*)=2 from rewards where customer_id=transfer and status='redeemed' and stamp_milestone in (3,6)), 'Previously used paper rewards recorded';
  assert (select count(*)=2 from rewards where customer_id=transfer and status='available' and stamp_milestone in (9,12)), 'Unclaimed paper rewards remain available';
  begin
    perform staff_transfer_physical_card(transfer,12,o,s,'{}');
    raise exception 'Double transfer was accepted';
  exception when others then
    if sqlerrm not like 'Old card already credited%' then raise; end if;
  end;
  insert into customers(brand_id,phone,name,stamp_balance,lifetime_stamps) values(b.id,'+6590000005','In-progress digital',1,1) returning * into c;
  begin
    perform staff_transfer_physical_card(c.id,3,o,s,'{}');
    raise exception 'Ambiguous merged transfer was accepted';
  exception when others then
    if sqlerrm not like 'Manager review needed%' then raise; end if;
  end;
  assert (select stamp_balance=1 and not migration_credited from customers where id=c.id), 'Rejected transfer changes nothing';
  insert into customers(brand_id,phone,name) values(b.id,'+6590000006','Wrong paper milestone') returning * into c;
  begin
    perform staff_transfer_physical_card(c.id,3,o,s,array[6]);
    raise exception 'Unreached paper reward was accepted';
  exception when others then
    if sqlerrm not like 'Only reached milestone%' then raise; end if;
  end;
  update brands set migration_until=current_date-1 where id=b.id;
  begin
    perform staff_transfer_physical_card(c.id,3,o,s,'{}');
    raise exception 'Expired migration accepted';
  exception when others then
    if sqlerrm not like 'Old-card migration window has closed%' then raise; end if;
  end;
  assert not has_function_privilege('anon','public.staff_transfer_physical_card(uuid,integer,uuid,uuid,integer[])','EXECUTE'), 'Transfer RPC is not public';
  assert not has_function_privilege('authenticated','public.add_stamps(uuid,integer,text,uuid,uuid,integer,text,boolean)','EXECUTE'), 'Award RPC remains service-only';
  assert stamp_reward_distance(2,12,b.reward_milestones)=1 and stamp_reward_distance(5,12,b.reward_milestones)=1 and stamp_reward_distance(8,12,b.reward_milestones)=1, 'Distance follows every milestone';
end $$;
