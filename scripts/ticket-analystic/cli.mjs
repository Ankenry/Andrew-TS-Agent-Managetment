#!/usr/bin/env node
import {readFile} from 'node:fs/promises';import {parseEnv} from 'node:util';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';import pg from 'pg';
import {createStore,schemaName} from './store.mjs';import {createSource} from './source.mjs';import {createSync} from './sync.mjs';import {AnalysticError} from './contracts.mjs';
import {databaseUrl} from '../hachimi-db.mjs';
export async function main(args){
  const command=args[0]||'verify',flags=Object.fromEntries(args.slice(1).filter(s=>s.startsWith('--')).map(s=>{const at=s.indexOf('=');return at<0?[s.slice(2),true]:[s.slice(2,at),s.slice(at+1)];}));
  const env=parseEnv(await readFile(new URL('../../.env_my',import.meta.url),'utf8').catch(()=>''));
  const connectionString=process.env.TICKET_ANALYSTIC_DATABASE_URL||databaseUrl();
  const schema=String(flags.schema||'public');schemaName(schema);const pool=new pg.Pool({connectionString,max:4,connectionTimeoutMillis:5000});const store=createStore({pool,schema});
  try{
    if(command==='verify'){console.log(JSON.stringify({schemaReady:await store.verify(),schema}));return;}
    if(command==='collector-status'){console.log(JSON.stringify(await store.collectorStatus()));return;}
    if(command==='collector-transition'){
      if(flags.apply!==true)throw new AnalysticError('EXPLICIT_APPLY_REQUIRED');
      console.log(JSON.stringify(await store.transitionCollectorLegacy({expectedCheckpointHash:flags.expectedHash,requestId:flags.requestId},{id:'local-cli',channel:'cli',humanVerified:false})));return;
    }
    if(command==='collector-config'){
      if(flags.apply!==true){console.log(JSON.stringify(await store.collectorStatus()));return;}
      if(!['true','false'].includes(flags.enabled))throw new AnalysticError('EXPLICIT_ENABLED_REQUIRED');
      const input={expectedRevision:Number(flags.expectedRevision),enabled:flags.enabled==='true',confirm:flags.confirm,...flags.until!==undefined?{observeUntil:flags.until==='none'?null:flags.until}:{},...flags.clearSourceBlock===true?{clearSourceBlock:true}:{}};
      console.log(JSON.stringify(await store.configureCollector(input,{id:'local-cli',channel:'cli',humanVerified:false})));return;
    }
    if(command==='migrate'){
      if(flags.apply!==true)throw new AnalysticError('EXPLICIT_APPLY_REQUIRED');
      if(await store.verify()){console.log(JSON.stringify({schemaReady:true,alreadyPresent:true}));return;}
      const c=await pool.connect();try{await c.query('BEGIN');await c.query('SET LOCAL search_path TO '+schemaName(schema));await c.query(await readFile(new URL('../../db/migrations/20261113_ticket_analystic.sql',import.meta.url),'utf8'));await c.query('COMMIT');}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
      console.log(JSON.stringify({schemaReady:await store.verify()}));return;
    }
    if(command==='sync'){
      if(flags.apply!==true)throw new AnalysticError('EXPLICIT_APPLY_REQUIRED');
      const source=createSource({key:process.env.API_AVADA_TICKET||env.API_AVADA_TICKET,store});
      const result=await createSync({store,source,enabled:true}).run({requestId:flags.requestId,from:flags.from,to:flags.to,requestBudget:Number(flags.budget||30)},{id:'local-cli',channel:'cli',humanVerified:false});console.log(JSON.stringify(result));return;
    }
    throw new AnalysticError('UNKNOWN_COMMAND');
  }finally{await pool.end();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main(process.argv.slice(2)).catch(e=>{console.error(e instanceof AnalysticError?e.code:'OPERATION_FAILED');process.exitCode=1;});
