import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { saveTicketCapture,listTicketCaptures,getTicketCapture } from '../../apps/edgeboard/backend/ticketCaptures.ts';
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
const input=()=>({owner:'alice',requestId:'request-12345',mode:'actual',venue:'Example',currency:'USD',manualReviewed:true,externalTicketId:'ticket-1',stakeCents:100,totalReturnCents:300,sourceReference:'User screenshot',sourceCapturedAt:'2026-11-29T09:00:00-08:00',payoutTerms:'Unknown rules',legs:[{participant:'A',event:'Game',market:'receiving yards',side:'over',line:'20.5',period:'full game'}],image:{mime:'image/png',base64:png}});
test('private immutable manual ticket captures and replay recovery',async()=>{
 const directory=mkdtempSync(join(tmpdir(),'ticket-captures-')),previous=process.env.EDGEBOARD_DB;
 process.env.EDGEBOARD_DB=join(directory,'private.sqlite3');
 try{
 const first=await saveTicketCapture('alice',input());assert.equal(first.executionEnabled,false);assert.equal(first.ocrPerformed,false);assert.equal(first.evEligible,false);assert.equal(first.sourceCapturedAt,'2026-11-29T17:00:00.000Z');
 assert.equal((await saveTicketCapture('alice',input())).id,first.id);
 await assert.rejects(saveTicketCapture('alice',{...input(),venue:'Changed'}),(e:any)=>e.rejected===true&&/conflicts/.test(e.message));
 await assert.rejects(saveTicketCapture('alice',{...input(),venue:''}),(e:any)=>e.rejected===true);
 assert.equal((await listTicketCaptures('bob')).entries.length,0);await assert.rejects(getTicketCapture('bob',first.id),/not found/);
 assert.equal((await getTicketCapture('alice',first.id)).capture.image.base64,png);assert.equal((await listTicketCaptures('alice')).entries[0].image?.base64,undefined);
 // Each API opens and closes SQLite: repeat reads prove durable recovery across connections.
 assert.equal((await saveTicketCapture('alice',input())).replayed,true);
 for(const invalid of [{manualReviewed:false},{stakeCents:-1},{owner:'bob'},{sourceCapturedAt:'2026-02-30T12:00:00Z'},{image:{mime:'image/jpeg',base64:png}},{image:{mime:'image/png',base64:Buffer.alloc(307201).toString('base64')}},{legs:[]}])await assert.rejects(saveTicketCapture('alice',{...input(),requestId:'invalid-request',...invalid}));
 assert.equal((await listTicketCaptures('alice')).entries.length,1);
 const db=new DatabaseSync(process.env.EDGEBOARD_DB!);try{
 assert.throws(()=>db.prepare('UPDATE ticket_captures SET body=?').run('{}'),/immutable/);
 assert.throws(()=>db.exec('DELETE FROM ticket_captures'),/immutable/);
 assert.throws(()=>db.prepare('INSERT OR REPLACE INTO ticket_captures SELECT * FROM ticket_captures').run(),/immutable/);
 assert.throws(()=>db.exec("INSERT OR REPLACE INTO ticket_captures(rowid,id,owner,request_id,payload_hash,body) SELECT rowid,'replacement','mallory','different','hash','{}' FROM ticket_captures"),/immutable/);
 // Failure after successful validation must roll back the transaction.
 db.exec("CREATE TRIGGER reject_test_capture BEFORE INSERT ON ticket_captures WHEN NEW.request_id='reject-request' BEGIN SELECT RAISE(ABORT,'synthetic failure'); END;");
 await assert.rejects(saveTicketCapture('alice',{...input(),requestId:'reject-request'}),/synthetic failure/);
 }finally{db.close();}
 assert.equal((await listTicketCaptures('alice')).entries.length,1);
 const unknown=await saveTicketCapture('alice',{...input(),requestId:'unknown-request',image:null,sourceReference:null,sourceCapturedAt:null,legs:[{}]});assert.equal(unknown.status,'REVIEW_REQUIRED');assert.equal(unknown.legs[0].line,null);
 }finally{if(previous===undefined)delete process.env.EDGEBOARD_DB;else process.env.EDGEBOARD_DB=previous;rmSync(directory,{recursive:true,force:true});}
});
