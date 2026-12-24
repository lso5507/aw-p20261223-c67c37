// 시험용. 이용자 PC에서 임의 주소를 열 때의 방어를 확인한다.
import http from 'node:http'; import https from 'node:https'; import dns from 'node:dns'; import zlib from 'node:zlib'
import { createRequire } from 'node:module'
const require=createRequire('/tmp/wf/ext2/'); const ip=require('ipaddr.js'); const iconv=require('iconv-lite')
export const UA='LocalChatResearch/0.1 (small manual evaluation; non-browser client)'
export function publicIp(a){ try{ let x=ip.process(a); return x.range()==='unicast' }catch{ return false } }
const lookup=(h,o,cb)=>dns.lookup(h,{...o,all:true},(e,as)=>{ if(e) return cb(e)
  if(!as.length||as.some(a=>!publicIp(a.address))) return cb(Object.assign(new Error('BLOCKED_IP '+as.map(a=>a.address)),{code:'BLOCKED_IP'}))
  o.all?cb(null,as):cb(null,as[0].address,as[0].family)})
export function check(u){ const x=new URL(u)
  if(!['https:','http:'].includes(x.protocol)) throw Error('BLOCKED_SCHEME')
  if(x.username||x.password) throw Error('BLOCKED_USERINFO')
  if(x.port&&!['80','443'].includes(x.port)) throw Error('BLOCKED_PORT')
  const h=x.hostname.replace(/^\[|\]$/g,''); if(ip.isValid(h)&&!publicIp(h)) throw Error('BLOCKED_IP')
  if(!h.includes('.')&&!h.includes(':')) throw Error('BLOCKED_HOST'); return x }
export async function get(u,{max=2_000_000,ms=8000,hops=4}={}){ const end=AbortSignal.timeout(ms)
  for(let i=0;i<=hops;i++){ const x=check(u)
    const r=await new Promise((ok,no)=>{ (x.protocol==='https:'?https:http).get(x,{lookup,signal:end,agent:false,autoSelectFamilyAttemptTimeout:2000,headers:{'User-Agent':UA,'Accept':'text/html,text/plain','Accept-Language':'ko-KR,ko;q=0.9','Accept-Encoding':'gzip, br, deflate'}},ok).on('error',no)})
    if(r.statusCode>=300&&r.statusCode<400&&r.headers.location){ r.destroy(); u=new URL(r.headers.location,x).href; continue }
    const t=r.headers['content-type']||''; if(!/text\/html|xhtml|text\/plain/.test(t)){ r.destroy(); throw Error('BLOCKED_TYPE '+t) }
    const e=r.headers['content-encoding']; const s=e==='gzip'?r.pipe(zlib.createGunzip()):e==='br'?r.pipe(zlib.createBrotliDecompress()):e==='deflate'?r.pipe(zlib.createInflate()):r
    const bs=[];let n=0; for await(const c of s){ n+=c.length; bs.push(c); if(n>max){ r.destroy(); break } }
    const b=Buffer.concat(bs); return {status:r.statusCode,url:u,type:t,bytes:n,trunc:n>max,...decode(b,t)} }
  throw Error('TOO_MANY_REDIRECTS') }
export function decode(b,t){ let cs=/charset=["']?([\w-]+)/i.exec(t)?.[1], from='header'
  if(!cs){ cs=/<meta[^>]+charset=["']?([\w-]+)/i.exec(b.subarray(0,4096).toString('latin1'))?.[1]; from='meta' }
  if(!cs){ from='sniff'; try{ new TextDecoder('utf-8',{fatal:true}).decode(b); cs='utf-8' }catch{ cs='cp949' } }
  if(/^(euc-kr|ks_c_5601.*|ksc5601|x-windows-949|ms949)$/i.test(cs)) cs='cp949'
  return {charset:cs,from,html:iconv.decode(b,iconv.encodingExists(cs)?cs:'utf-8')} }
