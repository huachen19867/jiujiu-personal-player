import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { readColor, useVisualColor, VisualColor } from './VisualColor';
import { asset, enhanced } from '../lib/publicAsset';
import { Check, Sunrise, House, Palette } from 'lucide-react';
import { stationImage } from './AmbientBackground';
import type { Station } from '../radio/types';

export type Design = {
  first: 'local' | 'radio';
  local: 'classic' | 'cinema' | 'record';
  radio: 'classic' | 'cinema' | 'record';
  color: string;
  splash: boolean;
};
const key = 'jiujiu.design';
export function readDesign(): Design {
  let saved: Partial<Design> = {};
  try { saved = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch {}
  const legacy = enhanced || /\/study-dj\/index\.html$/i.test(location.pathname);
  return {
    first: saved.first === 'local' || saved.first === 'radio' ? saved.first : legacy ? 'radio' : 'local',
    local: saved.local === 'cinema' || saved.local === 'record' ? saved.local : 'classic',
    radio: saved.radio === 'cinema' || saved.radio === 'record' ? saved.radio : 'classic',
    color: readColor(saved.color),
    splash: saved.splash !== false,
  };
}
export function useDesign() {
  const [design, setDesign] = useState(readDesign);
  useVisualColor(design.color);
  function change(patch: Partial<Design>) {
    const next = { ...design, ...patch };
    setDesign(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
  }
  return {design, change};
}

const skins = [
  ['classic', '经典', '默认'],
  ['cinema', '雪夜放映室', ''],
  ['record', '唱片手帖', ''],
] as const;

export function DesignOptions({ design, change, area }: ReturnType<typeof useDesign> & { area: Design['first'] }) {
  const [target, setTarget] = useState(area);
  const title = target === 'local' ? '本地' : '花音';
  return <div className="design-options">
    <section className="appearance-line">
      <h3><House size={18} />启动首页</h3>
      <div className="setting-segment" role="group" aria-label="启动首页">
        {(['local','radio'] as const).map(first =>
          <button key={first} aria-pressed={design.first === first} onClick={() => change({ first })}>
            {first === 'local' ? '本地优先' : '花音优先'}
          </button>)}
      </div>
    </section>
    <section className="appearance-skins">
      <div className="appearance-line">
        <h3><Palette size={18} />皮肤</h3>
        <div className="setting-segment" role="group" aria-label="设置皮肤的页面">
          {(['local','radio'] as const).map(id =>
            <button key={id} aria-pressed={target === id} onClick={() => setTarget(id)}>
              {id === 'local' ? '本地' : '花音'}
            </button>)}
        </div>
      </div>
      <div className="skin-previews" role="group" aria-label={title + '皮肤'}>
        {skins.map(([id, name, badge]) => (
          <button type="button" key={id} aria-label={name} aria-pressed={design[target] === id}
            onClick={() => change({ [target]: id })}>
            <i className={'mini-' + id}>
              {design[target] === id && <span className="skin-tick"><Check size={14} strokeWidth={3} /></span>}
            </i>
            <span>{name}{badge && <small>{badge}</small>}</span>
          </button>
        ))}
      </div>
    </section>
    <VisualColor color={design.color} change={color => change({color})} />
    <button className="preference" aria-pressed={design.splash} onClick={()=>change({splash:!design.splash})}>
      <Sunrise size={19}/><span>雪夜开屏<small>轻触画面即可跳过</small></span>
      <i className="appearance-switch" aria-hidden="true" />
    </button>
  </div>
}

export function Bloom() {
  return <svg aria-hidden="true" className="hana-bloom" viewBox="-25 -25 50 50" fill="currentColor">
    {[0,72,144,216,288].map(a=><path key={a} transform={'rotate('+a+')'} d="M0 -2 C-15 -12 -8 -24 -2 -22 L0 -18 L2 -22 C9 -24 13 -12 0 -2Z"/>)}
  </svg>
}

export function Opening({enabled}:{enabled:boolean}) {
  const [visible, setVisible] = useState(()=>enabled && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    if(!visible)return;
    const stop=()=>setVisible(false);
    const timer=setTimeout(stop,ready?2550:3000);
    window.addEventListener('keydown',stop);
    return ()=>{clearTimeout(timer);window.removeEventListener('keydown',stop)};
  },[visible,ready]);
  if(!visible)return null;
  return <button className={'hana-opening'+(ready?' reveal':'')} aria-label="跳过开屏" onClick={()=>setVisible(false)}>
    <img alt="" fetchPriority="high" src={asset('/radio/winter-night.webp')} onLoad={()=>setReady(true)} onError={()=>setVisible(false)}/>
    <span className="opening-light" />
    <span className="opening-type"><Bloom/><b>花音</b><em>Hana</em><small>H A N A　 /　 S T E R E O</small></span>
  </button>
}

export function coverStyle(station?:Station, image?:string):CSSProperties {
  const tile=station?.tile ?? -1;
  const n=tile<0 ? 1 : tile<16 ? 4 : tile>=20 && tile<24 ? 2 : 1;
  const url=station?stationImage(station):image;
  return {
    backgroundImage:url?'url('+JSON.stringify(url)+')':undefined,
    backgroundSize:n===1?'cover':n*100+'% '+n*100+'%',
    backgroundPosition:n===1?'center':(tile%n)*100/(n-1)+'% '+(Math.floor(tile/n)%n)*100/(n-1)+'%',
  };
}

// Keep the outgoing artwork mounted until the next cover has decoded.
export function CoverScene({station,image}:{station?:Station;image?:string}) {
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const el=root.current!;
    const winter=station?.id==='jpop';
    const src=winter?asset('/radio/winter-night.webp'):station?stationImage(station):image;
    if(!src)return;
    let stale=false;
    const preload=new Image();
    const show=()=>{
      if(stale)return;
      const layer=document.createElement('div');
      layer.className='hana-frame'+(winter?' snowy':src.endsWith('turntable.webp')?' platter':'');
      const art=coverStyle(winter?undefined:station,src);
      for(const name of ['bloom-tone','bloom-art']){
        const i=document.createElement('i');
        i.className=name;
        Object.assign(i.style,art);
        layer.append(i);
      }
      while(el.childElementCount>=3)el.firstElementChild?.remove();
      const old=[...el.children];
      el.append(layer);
      const clear=()=>old.forEach(child=>child.remove());
      if(old.length && layer.animate && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
        layer.animate([{opacity:0},{opacity:1}],{duration:760,easing:'ease-in-out'}).finished.then(clear,clear);
      }else clear();
    };
    preload.onload=show;
    preload.onerror=()=>{
      if(stale)return;
      const fallback=asset('/radio/turntable.webp');
      const layer=document.createElement('div');
      layer.className='hana-frame platter';
      const i=document.createElement('i');
      i.className='bloom-art';
      Object.assign(i.style,coverStyle(undefined,fallback));
      layer.append(i);
      el.replaceChildren(layer);
    };
    preload.src=src;
    return ()=>{stale=true};
  },[station,image]);
  return <div className="hana-scene" ref={root} aria-hidden="true"/>;
}

export function Jacket({station,image,caption,script}:{station?:Station;image?:string;caption:string;script:string}) {
  const [failed, setFailed] = useState<string>();
  return <div className="hana-edition" aria-hidden="true">
    <div className="edition-line">HANA RECORDS<i/>STEREO</div>
    <div className="hana-album">
      <div className="grooves"><i/></div>
      <div className="paper-cover">
        <i style={station ? coverStyle(station) : undefined}>
          {image && image!==failed && <img alt="" src={image} onError={()=>setFailed(image)}/>}
        </i><b>Hana</b><em>{script}</em><span>{caption}</span><small/>
      </div>
    </div>
  </div>
}
