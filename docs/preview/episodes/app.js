const $ = q => document.querySelector(q)
const list = $('#list'), player = $('#player'), input = $('input')
let theme, current = episodes[1], playing = false, rate = 1, reverse = false, likedOnly = false
const saved = new Set(['65','62'])
const positions = {'64': 1838, '62': 751, '59':2690}
const time = n => Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')
const percent = e => 100*(positions[e.id]||0)/e.duration
const button = (cls,name,icon) => `<button class="${cls}" title="${name}" aria-label="${name}">${icons[icon]||icon}</button>`
const eq = '<i class="eq"><i></i><i></i><i></i><i></i></i>'
const apple = 'https://podcasts.apple.com/cn/podcast/id1883429226?i='
const waves = Array.from({length:84},(_,i)=>`<i style="background-position:${i*100/83}% 0;height:${14+74*Math.abs(Math.sin(i*82)*Math.cos(i*.58)+.1)}%"></i>`).join('')
// Keep proper nouns and short phrases together across Chinese line breaks.
const titleText = e => e.title.replace(/厦门|二十年|一群|招聘创业|手工窑烤|面包房|义乌|两周|HR|AI Native|项目管理|一人公司|情绪价值|生产力|产品经理|数智化|制造业|跨境电商|职场|职业咨询师|做FDE|怎么|几个月/g,'<span class="term">$&</span>')
const sequence = () => reverse ? episodes.slice().reverse() : episodes
function renderList() {
  const q=input.value.toLowerCase().trim()
  const rows=sequence().filter(e=>(!likedOnly||saved.has(e.id)) &&
    (e.id+e.guest+e.title).toLowerCase().includes(q))
  $('sup').textContent=rows.length+' 期'
  $('#likes').setAttribute('aria-pressed',likedOnly)
  $('#sort span').textContent=reverse?'最早':'最新'
  $('#sort').classList.toggle('reverse',reverse)
  list.innerHTML=rows.map(e=>{
    const active=e===current, checked=saved.has(e.id), progress=percent(e)
    const action=active&&playing?'暂停':'播放'
    const art=theme==='C'?cover(e.id):theme==='B'?`<i class="stripe"></i>${e.id}`:e.id
    const status=active? (playing?'正在播放':'继续收听') : progress===100?'已听完':progress?'听至 '+time(positions[e.id]):''
    return `<article data-id="${e.id}" class="${active?'current':''}" style="--pos:${progress}%">
      <button class="episode" aria-label="${action}第 ${e.id} 期 ${e.guest} ${e.title}">
        <span class="art">${art}<span class="on">${active&&playing?eq:icons.Play}</span></span>
        <span class="copy"><strong>${titleText(e)}</strong>
        <span class="meta">${active&&theme!=='C'?'<span>EP. '+e.id+'</span>':''}<b>${e.guest}</b><em></em>${e.date.replaceAll('-','.')}<span class="smallTime">${time(e.duration)}</span>
        <span class="status">${status}</span></span></span>
        <span class="duration">${time(e.duration)}</span>
      </button>
      <div class="actions">
        <button class="save" title="${checked?'取消收藏':'收藏'}" aria-label="收藏第 ${e.id} 期" aria-pressed="${checked}">${icons.Heart}</button>
        <a href="${apple+e.link}" target="_blank" rel="noopener noreferrer" aria-label="在 Apple 播客打开第 ${e.id} 期" title="打开单集原页">${icons.ArrowUpRight}</a>
      </div></article>`
  }).join('') || `<div class="empty">${q?'没有匹配的单集':'还没有收藏单集'}<button>查看全部</button></div>`
}
function renderPlayer(){
  const e=current
  document.body.classList.toggle('playing',playing)
  if(theme==='B' && $('#artwork').dataset.id!==e.id){
    $('#artwork').innerHTML=tape(e)
    $('#artwork').dataset.id=e.id
  }
  player.innerHTML=`<div class="info"><span class="mark">${theme==='C'?cover(e.id):e.id}</span>
    <div><small>灯下白 &nbsp; / &nbsp; ${e.guest}</small><strong>${titleText(e)}</strong></div></div>
    <div class="transport">${button('prev','上一集','SkipBack')}${button('play',playing?'暂停':'播放',playing?'Pause':'Play')}${button('next','下一集','SkipForward')}</div>
    <div class="seek"><span class="elapsed"></span><div class="track">${theme==='B'?waves:''}
      <input aria-label="播放进度" type="range" min="0" max="${e.duration}" value="${positions[e.id]||0}"></div>
      <span>${time(e.duration)}</span></div>
    ${button('speed','切换播放倍速',rate+'×')}`
  update()
}
function update(){
  const pos=positions[current.id]||0
  $('.elapsed').textContent=time(pos)
  $('.track input').value=pos
  $('.track input').setAttribute('aria-valuetext',time(pos))
  for(const el of [player,$('article.current')])el?.style.setProperty('--pos',percent(current)+'%')
}
function toggle(e){
  playing=e!==current||!playing
  current=e
  if(percent(e)>=100) positions[e.id]=0
  const focus=document.activeElement
  const selector=focus.closest('article')?`article[data-id="${e.id}"] .episode`:focus.closest('#player')?'.'+focus.className:null
  renderList()
  renderPlayer()
  if(selector) $(selector)?.focus({preventScroll:true})
}
function step(delta){
  const queue=sequence()
  toggle(queue[(queue.indexOf(current)+delta+queue.length)%queue.length])
}
list.onclick=event=>{
  const el=event.target.closest('article')
  if(!el) {
    if(event.target.closest('.empty button')){likedOnly=false;input.value='';renderList()}
    return
  }
  const e=episodes.find(e=>e.id===el.dataset.id)
  if(event.target.closest('.save')){
    saved.has(e.id)?saved.delete(e.id):saved.add(e.id)
    renderList()
    $(`article[data-id="${e.id}"] .save`)?.focus({preventScroll:true})
  } else if(event.target.closest('.episode'))toggle(e)
}
player.onclick=event=>{
  const btn=event.target.closest('button')
  if(!btn)return
  switch(btn.className){
    case 'play':toggle(current);break
    case 'prev':step(-1);break
    case 'next':step(1);break
    case 'speed':
      const speeds=[1,1.25,1.5,1.75,2,.75]
      rate=speeds[(speeds.indexOf(rate)+1)%speeds.length]
      btn.textContent=rate+'×'
  }
}
player.oninput=event=>{
  positions[current.id]=+event.target.value
  update()
}
$('.search').insertAdjacentHTML('afterbegin',icons.Search)
$('#likes').innerHTML=icons.Heart
$('.demo').insertAdjacentHTML('afterbegin',icons.VolumeX)
input.oninput=renderList
$('#likes').onclick=()=>{likedOnly=!likedOnly;renderList()}
$('#sort').onclick=()=>{reverse=!reverse;renderList()}
function layout(){
  theme=['#A','#B','#C'].includes(location.hash)?location.hash[1]:'A'
  document.body.dataset.theme=theme
  for(const a of document.querySelectorAll('nav a'))a.setAttribute('aria-current',a.hash==='#'+theme?'page':'false')
  renderList()
  renderPlayer()
  window.scrollTo(0,0)
}
window.onhashchange=layout
window.onkeydown=event=>{
  if(event.ctrlKey||event.metaKey||event.altKey||event.target.tagName==='INPUT')return
  if(['1','2','3'].includes(event.key))location.hash='ABC'[+event.key-1]
  if(event.code==='Space'&&event.target===document.body){event.preventDefault();toggle(current)}
}
setInterval(()=>{
  if(!playing)return
  positions[current.id]=Math.min((positions[current.id]||0)+rate*.5,current.duration)
  if(percent(current)>=100) {playing=false;renderList();renderPlayer()}
  else update()
},500)
landscape($('#mountains'))
layout()
