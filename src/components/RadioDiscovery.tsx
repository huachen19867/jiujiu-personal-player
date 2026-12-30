import { useEffect, useRef, useState } from 'react';
import {
  BookOpen, Feather, Headphones, Moon, Coffee, Music, Leaf, Sun, Star,
  Waves, Cloud, Flame, Plus, Pencil, Check, Trash2, Search, Globe, Play, X,
} from 'lucide-react';
import type { RadioGroup, RadioPlayer, Station } from '../radio/types';
import { searchDirectory } from '../radio/directory';
import { Overlay } from './Overlay';
import { coverStyle } from './PlayerDesign';

const icons = {
  book: [BookOpen,'书本'], feather:[Feather,'羽毛'], headphones:[Headphones,'耳机'],
  moon:[Moon,'月亮'], coffee:[Coffee,'咖啡'], music:[Music,'音符'],
  leaf:[Leaf,'叶子'], sun:[Sun,'太阳'], star:[Star,'星星'],
  waves:[Waves,'海浪'], cloud:[Cloud,'云朵'], flame:[Flame,'火焰'],
} as const;
export function GroupIcon({name}:{name:string}){
  const Icon=Object.hasOwn(icons,name)?icons[name as keyof typeof icons][0]:Music;
  return <Icon size={17}/>;
}

function newGroup(): RadioGroup {
  return {id: `group-${Date.now().toString(36)}`, name: '', icon: 'headphones', ids: []};
}

export function GroupEditor({radio, initial, close}: {
  radio: RadioPlayer; initial: RadioGroup | 'new' | 'list'; close: () => void;
}) {
  const [draft,setDraft]=useState<RadioGroup | undefined>(() =>
    initial === 'list' ? undefined : initial === 'new' ? newGroup() : initial);
  const [query,setQuery]=useState('');
  const [remove,setRemove]=useState(false);
  function edit(group?:RadioGroup){
    setQuery('');
    setRemove(false);
    setDraft(group);
  }
  const saved=radio.groups.some(g=>g.id===draft?.id);
  const duplicate=draft && (['全部电台','喜欢','最近收听'].includes(draft.name.trim()) ||
    radio.groups.some(g=>g.id!==draft.id && g.name.toLowerCase()===draft.name.trim().toLowerCase()));
  const reason=!draft?'':!draft.name.trim()?'请填写分组名称':duplicate?'该名称已被使用':!draft.ids.length?'请至少选择一个电台':'';
  const stations=radio.stations.filter(s=>(s.name+' '+s.genre).toLowerCase().includes(query.trim().toLowerCase()));
  return <Overlay title={!draft?'管理分组':remove?'删除分组':saved?'编辑分组':'新建分组'} close={close} kind="group-editor">
    {!draft ? <>
      {radio.groups.map(g=><button className="group-row" key={g.id} aria-label={'编辑 '+g.name} onClick={()=>edit(g)}>
        <GroupIcon name={g.icon}/><strong>{g.name}</strong><small>{g.ids.length} 台</small><Pencil size={16}/>
      </button>)}
      <button className="group-add" onClick={()=>edit(newGroup())}>
        <Plus size={17}/>新建分组
      </button>
      <p>编辑分组只会改变分类和轮播范围，不影响原有电台与收藏。</p>
      {radio.removedStations.length > 0 && <details className="removed-stations">
        <summary>已删除电台（{radio.removedStations.length}）</summary>
        <div className="member-list">
          {radio.removedStations.map(s => (
            <button key={s.id} className="group-row" aria-label={'恢复 ' + s.name} onClick={() => radio.addStation(s)}>
              <i style={coverStyle(s)} /><strong>{s.name}</strong><small>恢复</small>
            </button>
          ))}
        </div>
      </details>}
    </> : remove ? <>
      <p>删除「{draft.name}」分组？组内电台仍保留在全部电台中。</p>
      <div className="edit-actions"><button onClick={()=>setRemove(false)}>取消</button>
        <button className="delete-group" onClick={()=>{radio.editGroups(radio.groups.filter(g=>g.id!==draft.id));initial === 'list' ? edit() : close()}}>确认删除</button>
      </div>
    </> : <>
      <div className="group-name-field">
        <span><GroupIcon name={draft.icon}/></span>
        <input aria-label="分组名称" placeholder="分组名称" maxLength={12} value={draft.name}
          onChange={e=>setDraft({...draft,name:e.target.value})}/>
      </div>
      <div className="group-icons" role="group" aria-label="预设图标">
        {Object.entries(icons).map(([id,[Icon,label]])=>
          <button key={id} aria-label={label} title={label} aria-pressed={draft.icon===id}
            onClick={()=>setDraft({...draft,icon:id})}><Icon size={18}/></button>)}
      </div>
      <input aria-label="筛选组内候选电台" placeholder="查找电台或风格" value={query} onChange={e=>setQuery(e.target.value)}/>
      <div className="member-list">
        {stations.map(s=>{
          const selected=draft.ids.includes(s.id);
          return <button className="group-row" key={s.id} aria-pressed={selected}
            onClick={()=>setDraft({...draft,ids:selected?draft.ids.filter(id=>id!==s.id):[...draft.ids,s.id]})}>
            <i style={coverStyle(s)}/><strong>{s.name}</strong>{selected&&<Check size={17}/>}
          </button>
        })}
        {!stations.length&&<p>没有匹配的电台。可在「搜索电台」中添加网络电台。</p>}
      </div>
      <div className="edit-count" role="status">{reason || '已选 '+draft.ids.length+' 台'}</div>
      <div className="edit-actions">
        {saved&&<button className="delete-group" aria-label="删除分组" onClick={()=>setRemove(true)}><Trash2 size={16}/>删除</button>}
        {initial === 'list' ? <button onClick={()=>edit()}>返回</button> : <button onClick={close}>取消</button>}
        <button className="group-add" disabled={!!reason} onClick={()=>{
          const group={...draft,name:draft.name.trim()};
          radio.editGroups(saved?radio.groups.map(g=>g.id===draft.id?group:g):[...radio.groups,group]);
          if(!saved)radio.setTab(group.id);
          close();
        }}>保存</button>
      </div>
    </>}
  </Overlay>
}

export function StationSearch({query,change,close,radio}:{query:string;change:(value:string)=>void;close:()=>void;radio:RadioPlayer}){
  const [field,setField]=useState<'name'|'tag'>('name');
  const [found,setFound]=useState<Station[]>([]);
  const [status,setStatus]=useState('');
  const request=useRef<AbortController | null>(null);
  const [busy,setBusy]=useState(false);
  function reset(){
    request.current?.abort();
    setBusy(false);
    setStatus('');
    setFound([]);
  }
  useEffect(()=>()=>request.current?.abort(),[]);
  async function search(){
    if(!query.trim()||busy)return;
    reset();
    const ctrl=new AbortController();
    request.current=ctrl;
    setBusy(true);
    setStatus('正在查询网络电台…');
    try{
      const {items,source}=await searchDirectory(query,field,ctrl.signal,early=>{
        if(ctrl.signal.aborted)return;
        setStatus('AirwaveDB · '+early.length+' 台，正在查询实时目录…');
        setFound(early);
      });
      if(ctrl.signal.aborted)return;
      setStatus(source+(items.length?' · '+items.length+' 台':' · 没有匹配的 HTTPS 电台，试试其他关键词。'));
      setFound(items);
    }catch(e){
      if(!ctrl.signal.aborted)setStatus((e as Error).message);
    }finally{
      if(!ctrl.signal.aborted)setBusy(false);
    }
  }
  return <div className="directory">
    <form className="station-filter" onSubmit={e=>{e.preventDefault();void search()}}>
      <Search size={18}/>
      <input type="search" autoFocus maxLength={90} placeholder="搜索电台、风格" aria-label="搜索全部电台或风格"
        value={query} onChange={e=>{reset();change(e.target.value)}} onKeyDown={e=>{if(e.key==='Escape')close()}}/>
      <button className="search-web" disabled={!query.trim()||busy}><Globe size={15}/>{busy?'搜索中':'搜网络'}</button>
      <button type="button" aria-label="关闭电台搜索" onClick={close}><X size={18}/></button>
    </form>
    <div className="web-options">
      <span>网络搜索</span>
      {(['name','tag'] as const).map(f=><button key={f} aria-pressed={field===f} onClick={()=>{reset();setField(f)}}>{f==='name'?'台名':'风格'}</button>)}
      <small>点击搜网络或按回车才会向 Radio Browser 发送关键词</small>
    </div>
    {status&&<p className="web-status" role="status">{status}</p>}
    <div className="web-results">
      {found.map(s=>{
        const existing=radio.stations.find(st=>st.id===s.id||st.url===s.url);
        return <div key={s.id} className="web-result">
          <i style={coverStyle(existing||s)}/>
          <div><strong>{s.name}</strong><small>{s.genre}</small></div>
          <button title="加入全部电台" aria-label={'添加 '+s.name} disabled={!!existing} onClick={()=>radio.addStation(s)}>
            {existing?<Check size={17}/>:<Plus size={17}/>}{existing?'已添加':'添加'}
          </button>
          <button aria-label={'收听网络电台 '+s.name} title="添加并收听"
            onClick={()=>{radio.play(radio.addStation(s));close();window.scrollTo(0,0)}}><Play size={17}/></button>
        </div>
      })}
    </div>
    {query.trim()&&<h3>本机电台</h3>}
  </div>
}
