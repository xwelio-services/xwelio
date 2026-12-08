// Vérifie le chiffrement Web Push (RFC 8291) en déchiffrant comme le ferait le navigateur.
import assert from "node:assert/strict";
import { encryptPayload } from "../admin-push.js";
const s=crypto.subtle,enc=new TextEncoder();
const b64u=b=>Buffer.from(b).toString("base64url");
const ua=await s.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);
const uaPub=new Uint8Array(await s.exportKey("raw",ua.publicKey)),auth=crypto.getRandomValues(new Uint8Array(16));
const body=await encryptPayload({p256dh:b64u(uaPub),auth:b64u(auth)},JSON.stringify({title:"Nouvelle demande",body:"Test"}));
const salt=body.slice(0,16),rs=new DataView(body.buffer).getUint32(16),idlen=body[20],asPub=body.slice(21,21+idlen),cipher=body.slice(21+idlen);
assert.equal(rs,4096);assert.equal(idlen,65);
const hk=async(salt,ikm,info,n)=>new Uint8Array(await s.deriveBits({name:"HKDF",hash:"SHA-256",salt,info},await s.importKey("raw",ikm,"HKDF",false,["deriveBits"]),n*8));
const shared=new Uint8Array(await s.deriveBits({name:"ECDH",public:await s.importKey("raw",asPub,{name:"ECDH",namedCurve:"P-256"},false,[])},ua.privateKey,256));
const prk=await hk(auth,shared,Buffer.concat([enc.encode("WebPush: info\0"),uaPub,asPub]),32);
const cek=await hk(salt,prk,enc.encode("Content-Encoding: aes128gcm\0"),16),nonce=await hk(salt,prk,enc.encode("Content-Encoding: nonce\0"),12);
const plain=new Uint8Array(await s.decrypt({name:"AES-GCM",iv:nonce},await s.importKey("raw",cek,"AES-GCM",false,["decrypt"]),cipher));
assert.equal(plain.at(-1),2);
assert.deepEqual(JSON.parse(new TextDecoder().decode(plain.slice(0,-1))),{title:"Nouvelle demande",body:"Test"});
console.log("PASS web push: aes128gcm payload decrypts for the subscribed device");
