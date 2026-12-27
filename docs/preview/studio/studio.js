// Offline design studies. Only user-selected files go to the audio element.
const $ = selector => document.querySelector(selector)
const stage = $('#stage'), dialog = $('dialog'), audio = new Audio()
const styles = ['雪夜放映室','唱片手帖','蓝调频率']
const titles = ['雪落时分','城市夜航','午后咖啡','月光来信','灯火夜航','星河漫游']
const script = ['Winter Serenade','City Lights','Coffee Break','Moonlight','After Dark','Starry Night']
const records = {
  music: [
    ['LISTEN.moe','日系流行',0],['Nightride FM','霓虹电子',6],['Swiss Jazz','轻摇摆爵士',4],
    ['Fluid','低保真节拍',3],['CINEMIX','电影配乐',2],['Drone Zone','深空氛围',9]
  ],
  podcast: [
    ['忽左忽右','历史与文化',8],['声东击西','全球观察',11],['商业就是这样','商业分析',13],
    ['故事 FM','人物故事',10],['随机波动','社会与人文',12],['科学史评话','科学史',1]
  ],
  local: [
    ['雪落时分','冬日来信',15],['城市夜航','晚风',13],['午后咖啡','日光室',5],
    ['月光来信','无声电影',14],['灯火夜航','飞行日志',7],['星河漫游','深蓝',9]
  ]
}
const names = {music:'音乐', podcast:'播客', local:'本地音乐'}
const choice = {music:0,podcast:0,local:0}
let mode = 'music', lastRadio = 'music', view, playing = false, volume = .65, muted = false
let elapsed = 0, duration = 218, toastTimer, searchLikes = false
const liked = new Set()
const num = n => String(n).padStart(2,'0')
const format = n => num(Math.floor(n/60))+':'+num(Math.floor(n%60))
const escapeHtml = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const item = () => records[mode][choice[mode]]
const currentKey = i => mode+'-'+i
const icon = key => icons[key]
const btn = (act, label, html, cls='') => `<button class="${cls}" data-act="${act}" title="${label}" aria-label="${label}">${html}</button>`
const tilePosition = tile => `--x:${(tile%4)*100/3}%;--y:${Math.floor(tile/4)*100/3}%`
const art = (tile,cls='') => `<i class="art ${cls}" style="${tilePosition(tile)}"></i>`
const eq = '<span class="eq"><i></i><i></i><i></i><i></i></span>'
const mark = `<svg class="mark" viewBox="-25 -25 50 50" fill="currentColor">${[0,72,144,216,288].map(a=>`<path transform="rotate(${a})" d="M0 -2 C-15 -12 -8 -24 -2 -22 L0 -18 L2 -22 C9 -24 13 -12 0 -2Z"/>`).join('')}</svg>`
function header(){
  return `<header>
    <div class="wordmark">${mark}花音<span>HANA</span></div>
    <nav>${btn('local','本地音乐','本地音乐',mode==='local'?'on':'')}
      ${btn('radio','花音电台','花音电台',mode!=='local'?'on':'')}
      ${mode!=='local'?`<div class="sub">${['music','podcast'].map(s=>btn(s,names[s],names[s],mode===s?'on':'')).join('')}</div>`:''}</nav>
    <div class="tools">
      ${mode==='local'?btn('import','选择本地音频',icon('FolderOpen')):''}
      ${btn('find','搜索与收藏',icon('Search'))}
      <div class="concepts" aria-label="切换设计方案">${styles.map((s,i)=>btn('style'+i,s,'ABC'[i],i===view?'on':'')).join('')}</div>
      ${btn('full','切换全屏',icon(document.fullscreenElement?'Minimize':'Maximize'),'full')}
    </div></header>`
}
function transport(){
  return `<div class="transport">${btn('prev','上一项',icon('SkipBack'))}
   ${btn('play',playing?'暂停':'播放',icon(playing?'Pause':'Play'),'play')}
   ${btn('next','下一项',icon('SkipForward'))}</div>`
}
const heart = () => btn('like','收藏或取消收藏',icon('Heart'),'heart '+(liked.has(currentKey(choice[mode]))?'liked':''))
const sound = () => `<div class="sound">${btn('mute','切换静音',icon(muted||!volume?'VolumeX':'Volume2'))}
  <input type="range" min="0" max="100" aria-label="音量" value="${muted?0:volume*100}"></div>`
const info = () => `<div class="info"><strong>${item()[0]}</strong><small>${item()[1]}</small></div>`
function rows(cls,query=''){
  return records[mode].map(([name,tag,tile],i)=>{
    if(query && !(name+tag).toLowerCase().includes(query.toLowerCase()))return ''
    if(cls==='result' && searchLikes && !liked.has(currentKey(i)))return ''
    const active = i===choice[mode]
    const row=records[mode][i]
    const cover=view===0 && covers.get(row)
    const thumb=cover ? `<i class="art" style="background:url('${cover}') center/cover"></i>`
      : art(tile,view===0 && row===records.music[0]?'snow':'')
    return `<button class="row ${cls} ${active?'on':''}" data-act="pick${i}">
      <em>${active?eq:num(i+1)}</em>${thumb}<b>${name}</b><small>${tag}</small>
      <span class="rowEnd">${active&&playing?icon('Pause'):icon('Play')}</span></button>`
  }).join('')
}
function footer(){
  return `<footer><span>${'ABC'[view]}　${styles[view]}</span>
    ${btn('import','导入本地音频',item()[3]?'本地试听 · 添加音乐':'静音样稿 · 导入音频试听')}
    <span>${btn('style'+(view+2)%3,'上一套',icon('ChevronLeft'))} ${num(view+1)} / 03 ${btn('style'+(view+1)%3,'下一套',icon('ChevronRight'))}</span></footer>`
}
function cinema(){
  const n=choice[mode]%6
  return `<main class="cinema">
   <section class="film">
    <div class="kicker"><i></i> HANA　/　${mode==='music'?'RADIO':mode==='local'?'MUSIC':'PODCAST'}　　VOL. ${num(n+1)}</div>
    <h1>${mode==='local'?'唱片手帖':mode==='podcast'?'晚风来信':titles[n]}</h1>
    <div class="signature">${mode==='local'?'My Collection':mode==='podcast'?'Letters at Dusk':script[n]}</div>
    <div class="filmInfo">${eq}<b>${item()[0]}</b><i></i>${item()[1]}</div>
    <div class="filmBar">${transport()}${heart()}${sound()}</div>
   </section>
   <section class="strip">
     <div class="sectionTitle">${mode==='music'?'精选电台':mode==='local'?'我的歌单':'精选播客'}<i></i>${btn('find','查看全部','全部 '+icon('ArrowUpRight'))}</div>
     <div class="reel">${rows('mini')}</div>
   </section>
  </main>`
}
function sleeve(){
  const n = choice[mode]%6
  return `<main class="sleeve">
   <section class="edition">
    <div class="editionTop"><b>HANA RECORDS</b><i></i> STEREO　·　${num(n+1)}</div>
    <button class="album" data-act="next" aria-label="翻到下一张">
      <div class="vinyl"><div class="label">Hana<i></i>33 ⅓</div></div>
      <div class="jacket">${art(item()[2])}<div class="print"><span>Hana</span><em>${script[n]}</em></div>
      <div class="imprint"><b>${titles[n]}</b><i></i></div></div>
    </button>
    <div class="editionBottom"><span>HN–${num(n+1)}　/　SIDE A</span>${btn('next','翻到下一张','下一张 '+icon('ArrowUpRight'))}</div>
   </section>
   <section class="catalog">
    <div class="catalogTitle"><h1>${mode==='music'?'电台选集':mode==='local'?'我的唱片':'播客选集'}</h1>
    ${btn('find','查看收藏',icon('Heart')+' 收藏','showLiked')}</div>
    <div class="tracks">${rows('track')}</div>
   </section>
   <section class="console">
    <div class="now">${art(item()[2])}${info()}${heart()}</div>
    ${transport()}<div class="aux">${sound()}${btn('find','打开列表',icon('ListMusic'))}</div>
   </section>
  </main>`
}
function receiver(){
 const i = choice[mode], count = records[mode].length
 const steps = Array.from({length:51},(_,i)=>`<i class="${i%10?'':'tall'}"></i>`).join('')
 return `<main class="receiver">
   <section class="case">
    <div class="engraved"><b>Hana<span>音</span></b><i></i><span>STEREO　/　HN-99</span><div class="light"></div></div>
    <div class="hardware">
      <div class="speaker"><button class="screen" data-act="find" aria-label="换台">${art(item()[2])}<span>CH. ${num(i+1)}</span></button>
       <div class="grille"></div></div>
      <div class="controls">
       <div class="display">
        <div class="readout">${mode==='music'?'FM':mode==='local'?'AUX':'POD'} <i></i> ${item()[1]} <span>${eq}</span></div>
        <h1>${item()[0]}</h1>
        <div class="ticks">${steps}<b style="left:${i*100/Math.max(1,count-1)}%"></b>
          <input aria-label="调台" type="range" min="0" max="${count-1}" value="${i}"></div>
        <div class="scale">${[88,92,96,100,104,108].map(n=>`<span>${n}</span>`).join('')}</div>
       </div>
       <div class="deck"><div class="keys">${transport()}${heart()}</div>
        <label class="dial"><span>VOL</span><div class="knob"><i></i></div><input type="range" min="0" max="100" value="${volume*100}" aria-label="音量"></label></div>
      </div>
    </div>
   </section>
   <section class="presets">${records[mode].slice(0,6).map(([name,,tile],n)=>btn('pick'+n,'选择 '+name,art(tile)+'<span>'+name+'</span>',n===i?'on':'')).join('')}
   ${btn('find','全部频道',icon('ListMusic'))}</section>
 </main>`
}

function progress(){
  const range=$('.seek input')
  if(!range)return
  range.value=elapsed/duration*1000
  range.style.setProperty('--value',elapsed/duration*100+'%')
  $('.seek time').textContent=format(elapsed)
  $('.seek time:last-child').textContent=format(duration)
}
function setVolume(){
  audio.volume=volume
  audio.muted=muted
  const v=muted?0:volume
  stage.style.setProperty('--vol',v*100+'%')
  stage.style.setProperty('--angle',(v*270-135)+'deg')
  const b=$('.sound button')
  if(b)b.innerHTML=icon(v?'Volume2':'VolumeX')
}
// Keep the artwork mounted across transport, favorite and volume updates.
const backdrop = $('#backdrop')
const files = new WeakMap()
const covers = new Map()
let requested, revision=0
function rememberCover(record,url){
  covers.delete(record)
  covers.set(record,url)
  // Bound the number of embedded pictures kept alive in a long session.
  if(covers.size>12){
    const oldest=covers.keys().next().value
    URL.revokeObjectURL(covers.get(oldest))
    covers.delete(oldest)
  }
  const reel=$('.reel')
  if(reel){
    const left=reel.scrollLeft
    reel.innerHTML=rows('mini')
    reel.scrollLeft=left
  }
}
async function updateScene(){
  const record = view===0 ? item() : null
  if(requested===record)return
  requested=record
  const ticket=++revision
  if(!record){
    backdrop.replaceChildren()
    return
  }
  const layer=document.createElement('div')
  const winter=record===records.music[0]
  layer.className='scene'+(winter?' winter':'')
  layer.style.cssText=tilePosition(record[2])
  layer.innerHTML='<i class="wash"></i><i class="cover"></i>'
  const file=files.get(record)
  let url=covers.get(record)
  if(file && !url){
    const {picture}=await studioTags(file)
    if(ticket!==revision)return
    if(picture){
      const img=new Image()
      url=URL.createObjectURL(picture)
      img.src=url
      try{
        await img.decode()
      }catch{
        URL.revokeObjectURL(url)
        url=null
      }
      if(ticket!==revision){if(url)URL.revokeObjectURL(url);return}
    }
  }
  if(url){
    rememberCover(record,url)
    layer.classList.add('embedded')
    layer.style.setProperty('--image',`url("${url}")`)
  }else{
    const img=new Image()
    img.src='../../../public/radio/'+(winter?'winter-night':'stations')+'.webp'
    await img.decode().catch(()=>{})
  }
  if(ticket!==revision)return
  // Finish the oldest dissolve on rapid changes instead of stacking filters.
  while(backdrop.childElementCount>=3){
    const first=backdrop.firstElementChild
    first.nextElementSibling.getAnimations().forEach(a=>a.finish())
    first.remove()
  }
  const old=[...backdrop.children]
  backdrop.append(layer)
  if(old.length && !matchMedia('(prefers-reduced-motion: reduce)').matches){
    const fade=layer.animate([{opacity:0},{opacity:1}],{duration:760,easing:'ease-in-out'})
    await fade.finished.catch(()=>{})
  }
  for(const previous of old)previous.remove()
}
function render(){
  document.body.className='v'+view+(playing?' playing':'')+(mode==='local'?' local':'')
  document.title='花音 · '+styles[view]
  $('#interface').innerHTML=header()+[cinema,sleeve,receiver][view]()+footer()
  updateScene()
  if(mode!=='music'){
    const location=['.film','.console','.case'][view]
    $(location).insertAdjacentHTML('beforeend','<div class="seek"><time></time><input aria-label="进度" type="range" min="0" max="1000"><time></time></div>')
  }
  setVolume()
  progress()
  const active=$('.row.on,.presets .on')
  if(active){
    const list=active.parentElement
    const x=active.getBoundingClientRect().left-list.getBoundingClientRect().left
    const y=active.getBoundingClientRect().top-list.getBoundingClientRect().top
    if(x<0||x+active.offsetWidth>list.clientWidth)list.scrollLeft+=x-(list.clientWidth-active.offsetWidth)/2
    if(y<0||y+active.offsetHeight>list.clientHeight)list.scrollTop+=y-(list.clientHeight-active.offsetHeight)/2
  }
}
function toast(text){
  $('#status').textContent=text
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('#status').textContent='',2500)
}
function select(i,start=playing){
  stage.dataset.tuned='true'
  audio.pause()
  choice[mode]=(i+records[mode].length)%records[mode].length
  duration=mode==='podcast'?2486:218
  elapsed=0
  if(item()[3])audio.src=item()[3]
  else { audio.removeAttribute('src'); audio.load() }
  play(start)
}
function play(start){
  stage.dataset.tuned='true'
  playing=start
  if(start && item()[3])audio.play().catch(e=>{
    if(e.name!=='AbortError'){playing=false;render();toast('浏览器无法播放此音频')}
  })
  else audio.pause()
  render()
}
function changeView(){
 const key=location.hash.slice(1).toUpperCase()
 view=['A','B','C'].indexOf(key)
 if(view<0)view=0
 if(!playing && mode==='music' && !elapsed && !stage.dataset.tuned) choice.music=[0,1,3][view]
 render()
}
function showResults(){
  $('#results').innerHTML=rows('result',$('#query').value.trim())||'<p>暂无匹配的内容</p>'
  $('[data-act="favorites"]').classList.toggle('liked',searchLikes)
}
function search(likes){
 searchLikes=likes
 $('#sheet').innerHTML=`<div class="searchBar">${icon('Search')}<input id="query" type="search" placeholder="搜索${names[mode]}" aria-label="搜索${names[mode]}">${btn('favorites','只看收藏',icon('Heart'))}${btn('close','关闭',icon('X'))}</div><div id="results"></div>`
 showResults()
 dialog.showModal()
 $('#query').focus()
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button')
 if(!button){if(e.target===dialog)dialog.close();return}
 const act=button.dataset.act
 if(act.startsWith('style')){
    location.hash='ABC'[+act.slice(-1)]
 }else if(act.startsWith('pick')){
    dialog.close()
    const i=+act.slice(4)
    if(i===choice[mode])play(!playing)
    else select(i,true)
 }else if(act==='play'){
    if(!playing&&!item()[3])toast('静音演示 · 可从底部导入本地音乐试听')
    play(!playing)
 }else if(act==='prev'||act==='next')select(choice[mode]+(act==='next'?1:-1))
 else if(act==='radio'||Object.hasOwn(names,act)){
   const next=act==='radio'?lastRadio:act
   if(mode===next)return
   mode=next
   if(mode!=='local')lastRadio=mode
   select(choice[mode],false)
 }else if(act==='mute'){muted=!muted;if(!muted&&!volume)volume=.65;render()}
 else if(act==='import')$('#files').click()
 else if(act==='full'){
   const task=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
   task?.catch(()=>toast('当前浏览器不支持全屏'))
 }else if(act==='find')search(button.classList.contains('showLiked'))
 else if(act==='favorites'){searchLikes=!searchLikes;showResults()}
 else if(act==='close')dialog.close()
 else if(act==='like'){
   const key=currentKey(choice[mode])
   if(liked.has(key))liked.delete(key)
   else liked.add(key)
   render()
 }
})
// The dial sweeps clockwise from seven o'clock to five o'clock.
function adjustDial(e) {
  const target=e.target
  const r=target.getBoundingClientRect()
  const dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2
  if(Math.hypot(dx,dy)<r.width*.12)return
  const angle=Math.atan2(dx,-dy)*180/Math.PI
  if(Math.abs(angle)>150)return
  volume=Math.min(1,Math.max(0,(angle+135)/270))
  target.value=Math.round(volume*100)
  muted=false
  setVolume()
}
document.addEventListener('pointerdown',e=>{
  if(!e.target.matches('.dial input'))return
  e.preventDefault()
  e.target.setPointerCapture(e.pointerId)
  adjustDial(e)
})
document.addEventListener('pointermove',e=>{
  if(e.target.matches('.dial input')&&e.target.hasPointerCapture(e.pointerId))adjustDial(e)
})
document.addEventListener('input',e=>{
 const el=e.target
 if(el.id==='query')return showResults()
 if(el.closest('.sound,.dial')){
   volume=el.value/100;muted=false;setVolume()
 }else if(el.closest('.ticks')){
   const i=+el.value
   $('.ticks b').style.left=i*100/Math.max(1,records[mode].length-1)+'%'
   $('.display h1').innerHTML=records[mode][i][0]
 }else if(el.closest('.seek')){
   elapsed=el.value*duration/1000
   if(item()[3]&&audio.readyState)audio.currentTime=elapsed
   progress()
 }
})
document.addEventListener('change',e=>{
 if(e.target.closest('.ticks'))select(+e.target.value,true)
})
$('#files').onchange=e=>{
 const input=e.target
 if(!input.files.length)return
 if(!records.local[0][3])records.local=[]
 const start=records.local.length
 for(const f of input.files){
   const record=[escapeHtml(f.name.replace(/\.[^.]+$/,'')),'本地音乐',[3,6,14,9,2,11][records.local.length%6],URL.createObjectURL(f)]
   files.set(record,f)
   records.local.push(record)
 }
 input.value=''
 mode='local'
 select(start,true)
}
audio.onloadedmetadata=()=>{if(Number.isFinite(audio.duration)){duration=audio.duration;progress()}}
audio.ontimeupdate=()=>{if(item()[3]){elapsed=audio.currentTime;progress()}}
audio.onended=()=>select(choice[mode]+1,true)
setInterval(()=>{
 if(playing&&!item()[3]&&mode!=='music'){
   if(++elapsed>=duration)select(choice[mode]+1,true)
   else progress()
 }
},1000)
document.onkeydown=e=>{
 if(dialog.open||e.target.matches('input')||e.ctrlKey||e.metaKey||e.altKey)return
 if('123'.includes(e.key))location.hash='ABC'[+e.key-1]
 if(e.key===' '&&!e.target.matches('button')){e.preventDefault();play(!playing)}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft')select(choice[mode]+(e.key==='ArrowRight'?1:-1))
}
window.onhashchange=changeView
document.onfullscreenchange=render
changeView()
