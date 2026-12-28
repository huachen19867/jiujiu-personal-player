import { asset } from '../lib/publicAsset';
import type { Station } from './types';

// Query metadata only. A stream is opened exclusively by the playback controls.
const mirrors = ['de1','at1','de2'];
function publicUrl(value: unknown) {
  if(typeof value!=='string' || value.length>2048)return '';
  try {
    const u = new URL(value);
    if(u.protocol!=='https:' || u.username || u.password)return '';
    const host=u.hostname.replace(/\.$/,'');
    if(!host.includes('.') || /(?:^|\.)(?:localhost|local|internal|lan)$/.test(host) ||
      /^(?:0|10|127|169\.254|192\.168|172\.(?:1[6-9]|2\d|3[01])|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(host))return '';
    return u.href;
  }catch{return ''}
}
export function validStation(s:Station) {
  return !!s && /^(?:rb-[a-f0-9-]{36}|awb_[a-f0-9]{20})$/i.test(s.id) && !!publicUrl(s.url) && !!publicUrl(s.site)
    && typeof s.name==='string' && typeof s.genre==='string' && (s.category==='中'||s.category==='外')
    && Number.isInteger(s.tile) && s.tile>=0 && s.tile<16;
}
export function parseDirectory(data:unknown,source:'rb'|'awb'='rb'): Station[] {
  if(!Array.isArray(data))throw Error('目录格式不正确');
  const seen=new Set<string>();
  const result: Station[]=[];
  for(const row of data) {
    if(!row || typeof row.name!=='string' || !row.name.trim() || row.lastcheckok===0) continue;
    const url=publicUrl(row.url_resolved)||publicUrl(row.url);
    const id=source==='rb'?'rb-'+row.stationuuid:row.stationuuid;
    if(!url || seen.has(url) || seen.has(id))continue;
    const station:Station={
      id, url, name:row.name.trim().slice(0,90),
      site:publicUrl(row.homepage)||(source==='awb'?'https://airwavedb.riyo.me/':
        'https://www.radio-browser.info/history/'+encodeURIComponent(row.stationuuid)),
      genre:[row.countrycode,String(row.tags||'').split(',')[0],row.codec,Number(row.bitrate)>0?row.bitrate+'k':'']
        .filter(Boolean).join(' · ').slice(0,72) || '网络电台',
      category:['CN','TW','HK','MO'].includes(row.countrycode)?'中':'外',
      tile:1+(parseInt(id.slice(-4),16)%15),
      hls:row.hls===1 || /\.m3u8($|\?)/i.test(url),
      direct:true, noTitles:true,
    };
    if(!validStation(station))continue;
    seen.add(url);seen.add(id);
    result.push(station);
  }
  return result;
}
async function searchLive(query:string,field:'name'|'tag',signal:AbortSignal) {
  const params=new URLSearchParams({[field]:query.trim(),hidebroken:'true',order:'clickcount',reverse:'true',limit:'60'});
  for(const mirror of mirrors){
    if(signal.aborted)break;
    const attempt=new AbortController();
    const abort=()=>attempt.abort();
    const timeout=window.setTimeout(abort,2400);
    signal.addEventListener('abort',abort,{once:true});
    try{
      const response=await fetch('https://'+mirror+'.api.radio-browser.info/json/stations/search?'+params,
        {signal:attempt.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(response.ok)return parseDirectory(await response.json());
    }catch{ /* Try another public directory mirror. */ }
    finally{ clearTimeout(timeout); signal.removeEventListener('abort',abort); }
  }
  throw Error('暂时连不上网络电台目录。请稍后重试，已添加的电台仍可使用。');
}
// An ordinary script works under file:// too, where fetch of a sibling file is blocked.
// Keep only the compressed payload between searches.
type Row = [string,string,string,string,string,string,number,boolean,string];
let loading: Promise<string> | undefined;
async function snapshot() {
  if(typeof DecompressionStream==='undefined' || !Blob.prototype.stream)throw Error('当前浏览器无法解压电台目录');
  const host=window as Window & {hanaDirectory?:string};
  if(!loading)loading=new Promise<string>((resolve,reject)=>{
    const script=document.createElement('script');
    const finish=()=>{
      clearTimeout(timer);
      script.remove();
      if(host.hanaDirectory)resolve(host.hanaDirectory);
      else reject(Error('电台索引加载失败'));
    };
    const timer=window.setTimeout(finish,5000);
    script.onload=script.onerror=finish;
    script.src=asset('/radio/directory.js');
    document.head.append(script);
  });
  try {
    const data=atob(await loading);
    const bytes=new Uint8Array(data.length);
    for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i);
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).json() as Row[];
  }catch(error){
    loading=undefined;
    throw error;
  }
}

const genres=new Map(Object.entries({
  爵士:'jazz',古典:'classical',摇滚:'rock',流行:'pop',电子:'electronic',民谣:'folk',
  轻音乐:'easy listening',乡村:'country',蓝调:'blues',嘻哈:'hip hop',
}));
async function searchSnapshot(term:string,field:'name'|'tag',signal:AbortSignal){
  const rows=await snapshot();
  const matches=[];
  if(signal.aborted)return [];
  for(const [stationuuid,name,countrycode,tags,url,codec,bitrate,hls,homepage] of rows){
    if(!(field==='name'?name:tags).toLowerCase().includes(term))continue;
    matches.push({stationuuid,name,countrycode,tags,url,codec,bitrate,hls:Number(hls),homepage});
    if(matches.length===60)break;
  }
  return parseDirectory(matches,'awb');
}

export async function searchDirectory(query:string,field:'name'|'tag',signal:AbortSignal,preview:(s:Station[])=>void){
  const keyword=query.trim().toLowerCase();
  const term=field==='tag'?genres.get(keyword)??keyword:keyword;
  const offline=searchSnapshot(term,field,signal).catch(()=>null);
  const live=searchLive(term,field,signal).catch(()=>null);
  const local=await offline;
  if(local?.length && !signal.aborted)preview(local);
  const remote=await live;
  if(!local && !remote)throw Error('电台目录暂时不可用，请稍后重试。');
  const source=remote?.length ? (local?.length?'AirwaveDB + Radio Browser':'Radio Browser')
    : local ? '备用目录 · AirwaveDB' : 'Radio Browser';
  const seen=new Set<string>();
  const items=[...(local||[]),...(remote||[])].filter(station=>{
    if(seen.has(station.url))return false;
    seen.add(station.url);
    return true;
  });
  return {items,source};
}
