import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
try {
  const root=fileURLToPath(new URL('../',import.meta.url));
  const db = new PGlite();
  await db.exec(`create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;
  create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
-- Local WASM PostgreSQL lacks pgcrypto. This stub supplies test-only random defaults, never security checks.
  create function gen_random_bytes(n integer) returns bytea language sql volatile as $$
   select substring(decode(string_agg(replace(gen_random_uuid()::text,'-',''),''),'hex') from 1 for n) from generate_series(1,(n+15)/16) $$;`);
  for(const f of ['0001_schema.sql','0002_lock_down_rpc.sql','0003_launch_safety.sql','0004_auth_safety.sql','0005_messaging_safety.sql']) {
   await db.exec(readFileSync(root+'supabase/migrations/'+f,'utf8').replace('create extension if not exists "pgcrypto";',''));
  }
  await db.exec(`insert into brands(slug,name) values('chengdu-bowl','Chengdu Bowl'),('mala-test','Other Brand');
  insert into customers(brand_id,phone,name,stamp_balance,lifetime_stamps) select id,'+6590000001','Existing progress',8,8 from brands where slug='chengdu-bowl';`);
  await db.exec(readFileSync(root+'supabase/migrations/20261202082434_chengdu_physical_card_milestones.sql','utf8'));
  const outletMigration=readFileSync(root+'supabase/migrations/20261224073652_customer_signup_outlet_reporting.sql','utf8');
  await db.exec(outletMigration);
  await db.exec(outletMigration);
  console.log('All schema migrations loaded into isolated PostgreSQL WASM.');
  await db.exec(readFileSync(root+'tests/milestone-regression.sql','utf8'));
  console.log('PASS: milestone SQL business regression.');
  await db.exec(readFileSync(root+'tests/outlet-reporting-regression.sql','utf8'));
  console.log('PASS: outlet attribution, tenant isolation and reporting SQL regression.');
  await db.exec("update brands set slug='chengdu-milestone-fixture' where slug='chengdu-bowl'");
  for (const name of ['database_regression.sql','auth_database_regression.sql','messaging-regression.sql']) {
   await db.exec(readFileSync(root+'tests/'+name,'utf8').split('\n').filter(line=>!line.startsWith('\\')).join('\n'));
   console.log('PASS: '+name);
  }
  await db.close();

} catch(e) {console.error('SQL TEST ERROR:',e.message,e.where??'');process.exit(1)}
