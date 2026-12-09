const encoder=new TextEncoder();
const decoder=new TextDecoder();

export function bytesToBase64Url(value){
  const bytes=value instanceof Uint8Array?value:new Uint8Array(value);
  let binary="";
  for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
  return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}

export function base64UrlToBytes(value){
  if(typeof value!=="string"||!/^[A-Za-z0-9_-]*$/.test(value))throw new Error("Invalid WebAuthn encoding");
  const base64=value.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-value.length%4)%4);
  const binary=atob(base64);
  return Uint8Array.from(binary,char=>char.charCodeAt(0));
}

function readLength(bytes,state,additional){
  if(additional<24)return additional;
  if(additional===24)return bytes[state.offset++];
  if(additional===25){const n=(bytes[state.offset]<<8)|bytes[state.offset+1];state.offset+=2;return n;}
  if(additional===26){const n=new DataView(bytes.buffer,bytes.byteOffset+state.offset,4).getUint32(0);state.offset+=4;return n;}
  if(additional===27){
    const view=new DataView(bytes.buffer,bytes.byteOffset+state.offset,8);
    const n=view.getBigUint64(0);state.offset+=8;
    if(n>BigInt(Number.MAX_SAFE_INTEGER))throw new Error("WebAuthn CBOR value is too large");
    return Number(n);
  }
  throw new Error("Unsupported WebAuthn CBOR encoding");
}

export function parseCborItem(input,offset=0){
  const bytes=input instanceof Uint8Array?input:new Uint8Array(input),state={offset};
  const initial=bytes[state.offset++];
  if(initial===undefined)throw new Error("Truncated WebAuthn CBOR data");
  const major=initial>>5,additional=initial&31;
  if(major===7){
    if(additional===20)return{value:false,offset:state.offset};
    if(additional===21)return{value:true,offset:state.offset};
    if(additional===22)return{value:null,offset:state.offset};
    throw new Error("Unsupported WebAuthn CBOR simple value");
  }
  const length=readLength(bytes,state,additional);
  if(major===0)return{value:length,offset:state.offset};
  if(major===1)return{value:-1-length,offset:state.offset};
  if(major===2){
    const end=state.offset+length;if(end>bytes.length)throw new Error("Truncated WebAuthn byte string");
    return{value:bytes.slice(state.offset,end),offset:end};
  }
  if(major===3){
    const end=state.offset+length;if(end>bytes.length)throw new Error("Truncated WebAuthn text string");
    return{value:decoder.decode(bytes.slice(state.offset,end)),offset:end};
  }
  if(major===4){
    const value=[];for(let i=0;i<length;i++){const item=parseCborItem(bytes,state.offset);value.push(item.value);state.offset=item.offset;}
    return{value,offset:state.offset};
  }
  if(major===5){
    const value=new Map();for(let i=0;i<length;i++){const key=parseCborItem(bytes,state.offset);state.offset=key.offset;const item=parseCborItem(bytes,state.offset);state.offset=item.offset;value.set(key.value,item.value);}
    return{value,offset:state.offset};
  }
  throw new Error("Unsupported WebAuthn CBOR type");
}

function assertClientData(encoded,type,challenge,origin){
  let data;
  try{data=JSON.parse(decoder.decode(base64UrlToBytes(encoded)));}catch{throw new Error("Invalid WebAuthn client data");}
  if(data.type!==type||data.challenge!==challenge||data.origin!==origin||data.crossOrigin===true)throw new Error("WebAuthn origin or challenge mismatch");
  return data;
}

async function assertRpIdHash(authData,rpId){
  if(authData.length<37)throw new Error("Invalid WebAuthn authenticator data");
  const expected=new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(rpId)));
  let difference=0;for(let i=0;i<32;i++)difference|=authData[i]^expected[i];
  if(difference!==0)throw new Error("WebAuthn relying party mismatch");
}

function readSignCount(authData){
  return new DataView(authData.buffer,authData.byteOffset+33,4).getUint32(0);
}

function assertUserVerification(authData){
  const flags=authData[32];
  if((flags&0x01)===0||(flags&0x04)===0)throw new Error("WebAuthn user verification required");
  return flags;
}

export async function extractRegistrationCredential({clientDataJSON,attestationObject,challenge,origin,rpId,rawId}){
  assertClientData(clientDataJSON,"webauthn.create",challenge,origin);
  const attestation=parseCborItem(base64UrlToBytes(attestationObject)).value;
  if(!(attestation instanceof Map)||attestation.get("fmt")!=="none"||!(attestation.get("attStmt") instanceof Map)||attestation.get("attStmt").size!==0)throw new Error("Unsupported WebAuthn attestation");
  const authData=attestation.get("authData");
  if(!(authData instanceof Uint8Array))throw new Error("Missing WebAuthn authenticator data");
  await assertRpIdHash(authData,rpId);
  const flags=assertUserVerification(authData);
  if((flags&0x40)===0||authData.length<55)throw new Error("Missing WebAuthn credential data");
  const credentialLength=(authData[53]<<8)|authData[54];
  const credentialStart=55,credentialEnd=credentialStart+credentialLength;
  if(!credentialLength||credentialEnd>=authData.length)throw new Error("Invalid WebAuthn credential identifier");
  const credentialId=authData.slice(credentialStart,credentialEnd);
  if(bytesToBase64Url(credentialId)!==rawId)throw new Error("WebAuthn credential identifier mismatch");
  const cose=parseCborItem(authData,credentialEnd).value;
  if(!(cose instanceof Map)||cose.get(1)!==2||cose.get(3)!==-7||cose.get(-1)!==1)throw new Error("Only ES256 P-256 passkeys are supported");
  const x=cose.get(-2),y=cose.get(-3);
  if(!(x instanceof Uint8Array)||!(y instanceof Uint8Array)||x.length!==32||y.length!==32)throw new Error("Invalid WebAuthn public key");
  return{credentialId:rawId,publicKeyJwk:{kty:"EC",crv:"P-256",x:bytesToBase64Url(x),y:bytesToBase64Url(y),ext:true,key_ops:["verify"]},signCount:readSignCount(authData)};
}

function derEcdsaToRaw(signature){
  if(signature.length===64)return signature;
  let offset=0;
  const readByte=()=>{if(offset>=signature.length)throw new Error("Invalid WebAuthn signature");return signature[offset++];};
  const readDerLength=()=>{const first=readByte();if(first<128)return first;const count=first&127;if(count<1||count>2)throw new Error("Invalid WebAuthn signature length");let length=0;for(let i=0;i<count;i++)length=(length<<8)|readByte();return length;};
  if(readByte()!==0x30)throw new Error("Invalid WebAuthn signature");
  const sequenceLength=readDerLength();if(sequenceLength!==signature.length-offset)throw new Error("Invalid WebAuthn signature length");
  const readInteger=()=>{
    if(readByte()!==0x02)throw new Error("Invalid WebAuthn signature integer");
    const length=readDerLength();let value=signature.slice(offset,offset+length);offset+=length;
    while(value.length>32&&value[0]===0)value=value.slice(1);
    if(value.length>32)throw new Error("Invalid WebAuthn signature integer");
    const out=new Uint8Array(32);out.set(value,32-value.length);return out;
  };
  const r=readInteger(),s=readInteger();
  if(offset!==signature.length)throw new Error("Invalid WebAuthn signature");
  const raw=new Uint8Array(64);raw.set(r);raw.set(s,32);return raw;
}

export async function verifyAssertion({clientDataJSON,authenticatorData,signature,challenge,origin,rpId,publicKeyJwk,previousSignCount=0}){
  assertClientData(clientDataJSON,"webauthn.get",challenge,origin);
  const authData=base64UrlToBytes(authenticatorData);
  await assertRpIdHash(authData,rpId);
  assertUserVerification(authData);
  const signCount=readSignCount(authData);
  if(previousSignCount>0&&signCount>0&&signCount<=previousSignCount)throw new Error("WebAuthn authenticator counter did not advance");
  const clientHash=new Uint8Array(await crypto.subtle.digest("SHA-256",base64UrlToBytes(clientDataJSON)));
  const signed=new Uint8Array(authData.length+clientHash.length);signed.set(authData);signed.set(clientHash,authData.length);
  const key=await crypto.subtle.importKey("jwk",publicKeyJwk,{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
  const valid=await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,derEcdsaToRaw(base64UrlToBytes(signature)),signed);
  if(!valid)throw new Error("Invalid WebAuthn signature");
  return{signCount};
}

export function webAuthnChallengeFromClientData(clientDataJSON){
  try{
    const data=JSON.parse(decoder.decode(base64UrlToBytes(clientDataJSON)));
    return typeof data.challenge==="string"?data.challenge:"";
  }catch{return"";}
}
