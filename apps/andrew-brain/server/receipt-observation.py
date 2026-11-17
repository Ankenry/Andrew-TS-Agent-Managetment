"""Read one known Orca receipt as metadata; never load prompt or session history."""
import json, sqlite3, sys, hashlib
from pathlib import Path
p=Path(sys.argv[1]); key=sys.argv[2]
if not p.is_file() or p.is_symlink():
    print(json.dumps({'available':False,'reason':'receipt_store_unavailable'}));sys.exit(0)
try:
    db=sqlite3.connect(p.as_uri()+'?mode=ro',uri=True,timeout=1)
    db.execute('PRAGMA query_only=ON');db.execute('BEGIN')
    db.create_function('receipt_sha256',1,lambda value: hashlib.sha256(value.encode('utf-8')).hexdigest())
    cols={r[1] for r in db.execute('PRAGMA table_info(mutation_receipts)')}
    if not {'request_id','method','state','receipt','created_at','updated_at'}.issubset(cols):raise ValueError('schema')
    rows=db.execute("SELECT method,state,created_at,updated_at,json_extract(receipt,'$.send.handle'),json_extract(receipt,'$.send.accepted'),json_extract(receipt,'$.send.bytesWritten'),json_object('requestId',json_extract(receipt,'$.send.prompt.requestId'),'processIncarnation',json_extract(receipt,'$.send.prompt.processIncarnation'),'provider',json_extract(receipt,'$.send.prompt.provider'),'stages',json_extract(receipt,'$.send.prompt.stages'),'generation',json_extract(receipt,'$.send.prompt.generation'),'observation',json_extract(receipt,'$.send.prompt.observation')),receipt_sha256(receipt) FROM mutation_receipts WHERE request_id=? LIMIT 2",(key,)).fetchall()
    result={'available':False,'reason':'receipt_not_found'}
    if len(rows)==1:
        method,state,created,updated,handle,accepted,byte_count,prompt,digest=rows[0]
        result={'available':method=='terminal.send','storeState':state,'createdAt':created,'updatedAt':updated,'receiptDigest':digest,'send':{'handle':handle,'accepted':accepted==1,'bytesWritten':byte_count,'prompt':json.loads(prompt) if prompt else None}}
    elif len(rows)>1:result={'available':False,'reason':'ambiguous_receipt'}
    db.rollback();db.close();print(json.dumps(result))
except Exception:
    print(json.dumps({'available':False,'reason':'receipt_read_unavailable'}))
