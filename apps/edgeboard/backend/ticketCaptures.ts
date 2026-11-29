import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, chmodSync } from 'node:fs';
import { dirname } from 'node:path';

export class TicketInputError extends Error { readonly rejected=true; }
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const fields = ['participant','event','market','side','line','period'] as const;
function text(value: unknown, name: string, max=400): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || value.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) throw Error(`Invalid ${name}`);
  return value.trim() || null;
}
function money(value: unknown, name: string) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 100000000) throw Error(`Invalid ${name}`);
  return value;
}
function normalize(body: any) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || body.manualReviewed !== true) throw Error('Review the manual transcription before saving');
  if (!['proposed','paper','actual'].includes(body.mode)) throw Error('Invalid mode');
  const venue=text(body.venue,'venue',120), currency=text(body.currency,'currency',3);
  if (!venue || !currency || !/^[A-Z]{3}$/.test(currency)) throw Error('Venue and three-letter currency are required');
  if (!Array.isArray(body.legs) || body.legs.length < 1 || body.legs.length > 20) throw Error('Provide one to twenty legs');
  const legs=body.legs.map((leg: any) => {
    if (!leg || typeof leg !== 'object' || Array.isArray(leg)) throw Error('Invalid leg');
    return Object.fromEntries(fields.map(key=>[key,text(leg[key],key)]));
  });
  let image: {mime:string;base64:string;sha256:string;byteLength:number}|null=null;
  if (body.image !== null && body.image !== undefined) {
    const i=body.image;
    if (!i || !['image/png','image/jpeg'].includes(i.mime) || typeof i.base64 !== 'string' || i.base64.length>409600 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(i.base64)) throw Error('Invalid PNG/JPEG image');
    const bytes=Buffer.from(i.base64,'base64');
    if (!bytes.length || bytes.length>307200 || bytes.toString('base64')!==i.base64) throw Error('Image exceeds 300 KiB or has invalid encoding');
    const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const jpeg=bytes.length>=4 && bytes[0]===255 && bytes[1]===216 && bytes[2]===255 && bytes.at(-2)===255 && bytes.at(-1)===217;
    if ((i.mime==='image/png'&&!png)||(i.mime==='image/jpeg'&&!jpeg)) throw Error('Image signature does not match MIME');
    image={mime:i.mime,base64:i.base64,sha256:hash(bytes),byteLength:bytes.length};
  }
  const result={mode:body.mode,venue,externalTicketId:text(body.externalTicketId,'ticket ID',160),currency,stakeCents:money(body.stakeCents,'stake'),totalReturnCents:money(body.totalReturnCents,'total return'),sourceReference:text(body.sourceReference,'source reference',800),sourceCapturedAt:text(body.sourceCapturedAt,'source capture time',50),payoutTerms:text(body.payoutTerms,'payout terms',2000),legs,image,manualReviewed:true};
  if (result.sourceCapturedAt) {
    const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.exec(result.sourceCapturedAt);
    const days=m?new Date(Date.UTC(Number(m[1]),Number(m[2]),0)).getUTCDate():0;
    if(!m||Number(m[2])<1||Number(m[2])>12||Number(m[3])<1||Number(m[3])>days||Number(m[4])>23||Number(m[5])>59||Number(m[6])>59||!Number.isFinite(Date.parse(result.sourceCapturedAt))) throw Error('Source capture time requires a real ISO calendar timestamp with timezone');
    result.sourceCapturedAt=new Date(result.sourceCapturedAt).toISOString();
  }
  return result;
}
function connect() {
  const path=process.env.EDGEBOARD_DB || 'data/edgeboard.sqlite3';
  mkdirSync(dirname(path),{recursive:true,mode:0o700});
  const db=new DatabaseSync(path);
  try { chmodSync(path,0o600); db.exec(`PRAGMA busy_timeout=10000; CREATE TABLE IF NOT EXISTS ticket_captures(id TEXT PRIMARY KEY,owner TEXT NOT NULL,request_id TEXT NOT NULL,payload_hash TEXT NOT NULL,body TEXT NOT NULL,UNIQUE(owner,request_id));
  CREATE TRIGGER IF NOT EXISTS ticket_captures_no_update BEFORE UPDATE ON ticket_captures BEGIN SELECT RAISE(ABORT,'Ticket evidence is immutable'); END;
  CREATE TRIGGER IF NOT EXISTS ticket_captures_no_delete BEFORE DELETE ON ticket_captures BEGIN SELECT RAISE(ABORT,'Ticket evidence is immutable'); END;
  CREATE TRIGGER IF NOT EXISTS ticket_captures_no_replace BEFORE INSERT ON ticket_captures WHEN EXISTS(SELECT 1 FROM ticket_captures WHERE id=NEW.id OR rowid=NEW.rowid OR (owner=NEW.owner AND request_id=NEW.request_id)) BEGIN SELECT RAISE(ABORT,'Ticket evidence is immutable'); END;`); } catch(e) {db.close();throw e;}
  return db;
}
function ownerId(owner: string) {if(typeof owner!=='string'||!owner||owner.length>300)throw Error('Owner required');}
export async function saveTicketCapture(owner: string, body: any) {
  ownerId(owner);
  if (body?.owner !== owner) throw new TicketInputError('Account changed; reload ticket evidence');
  if(typeof body.requestId!=='string'||!/^[A-Za-z0-9_-]{8,100}$/.test(body.requestId))throw new TicketInputError('Valid request ID required');
  let payload:ReturnType<typeof normalize>;
  try{payload=normalize(body);}catch(e){throw new TicketInputError((e as Error).message);}
  const payloadHash=hash(JSON.stringify(payload)), db=connect();
  try {
    db.exec('BEGIN IMMEDIATE');
    const prior=db.prepare('SELECT payload_hash,body FROM ticket_captures WHERE owner=? AND request_id=?').get(owner,body.requestId) as any;
    if(prior){if(prior.payload_hash!==payloadHash)throw new TicketInputError('Request ID conflicts with a different capture');const original=JSON.parse(prior.body);db.exec('COMMIT');return {...original,replayed:true};}
    const complete=payload.externalTicketId && payload.stakeCents!==null && payload.totalReturnCents!==null && payload.sourceCapturedAt && payload.payoutTerms && (payload.sourceReference||payload.image) && payload.legs.every(leg=>fields.every(key=>leg[key]!==null));
    const record={...payload,id:randomUUID(),requestId:body.requestId,payloadHash,capturedAt:new Date().toISOString(),provenance:'USER_REPORTED',status:complete?'MANUALLY_REVIEWED':'REVIEW_REQUIRED',evEligible:false,execution:false,executionEnabled:false,ocrPerformed:false};
    db.prepare('INSERT INTO ticket_captures VALUES (?,?,?,?,?)').run(record.id,owner,body.requestId,payloadHash,JSON.stringify(record));
    db.exec('COMMIT');return {...record,replayed:false};
  } catch(e){try{db.exec('ROLLBACK');}catch{}throw e;} finally{db.close();}
}
export async function listTicketCaptures(owner: string) {
  ownerId(owner);const db=connect();try{return {owner,entries:db.prepare('SELECT body FROM ticket_captures WHERE owner=? ORDER BY rowid DESC LIMIT 100').all(owner).map((row:any)=>{const {image,...record}=JSON.parse(row.body);return {...record,image:image?{mime:image.mime,sha256:image.sha256,byteLength:image.byteLength}:null};})};}finally{db.close();}
}
export async function getTicketCapture(owner: string,id: string) {
  ownerId(owner);if(typeof id!=='string'||id.length>100)throw Error('Invalid capture ID');const db=connect();try{const row=db.prepare('SELECT body FROM ticket_captures WHERE owner=? AND id=?').get(owner,id) as any;if(!row)throw Error('Capture not found');return {owner,capture:JSON.parse(row.body)};}finally{db.close();}
}
