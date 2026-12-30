// The landscape is drawn once at print resolution. All textures are deterministic.
function landscape(canvas) {
  const c = canvas.getContext('2d')
  let seed = 817
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const {sin, cos, PI} = Math
  const line = (x,y,u,v,color,width=1) => {
    c.beginPath(); c.moveTo(x,y); c.lineTo(u,v); c.strokeStyle=color; c.lineWidth=width; c.stroke()
  }
  const disc = (x,y,r,ink) => {
    c.beginPath(); c.arc(x,y,r,0,2*PI); c.fillStyle=ink; c.fill()
  }
  const wash = c.createLinearGradient(0,0,0,530)
  wash.addColorStop(0,'#e4ded0'); wash.addColorStop(.56,'#f6eed9'); wash.addColorStop(1,'#d2d5c7')
  c.fillStyle=wash; c.fillRect(0,0,2700,530)
  disc(1800,152,79,'#c65535')
  for(let i=0;i<520;i++){
    const x=rnd()*2700,y=rnd()*530
    line(x,y,x+rnd()*420,y,'rgba(255,249,226,.16)',rnd()*3)
  }
  const profile = (x,j) => {
    const t=x/158+j*2.51
    return 265+j*29 + sin(t)*34 + cos(t*.45)*52 + 9*sin(t*4)+sin(t*13)*3+
        2*sin(t*27) - Math.max(0,x-2010)*(.25+j*.049) - 115*Math.exp(-(((x-1180)/246)**2))
  }
  for(let j=0;j<5;j++){
    const ink=['#bbbdb0','#9aa9a1','#718c85','#466762','#1f4141'][j]
    const base=348+j*22
    const grad=c.createLinearGradient(0,base-165,0,base)
    grad.addColorStop(0,ink);grad.addColorStop(1,'#e2dfcd')
    for(let x=0;x<2700;x++){
      const y=Math.min(base,profile(x,j)+rnd()*5)
      c.fillStyle=grad; c.fillRect(x,y,1,base-y)
      if (y<base-5 && j>1 && rnd()<.5) {
        const h=(rnd()**3*22+3)*(j-1)*(x>2230?1.35:.5)
        line(x,y+2,x,y-h,ink)
        for(let k=0;k<h;k+=1.5) line(x-k*rnd()*.19,y-h+k,x+k*rnd()*.19,y-h+k-1,ink,1.8)
      }
    }
    for(let i=0;i<900;i++){
      const x=rnd()*2700, y=base+rnd()**2*38
      line(x,y,x+12+rnd()*135,y,'rgba(255,251,235,.34)',rnd()*2)
    }
  }
  // Dark pine headland and its broken reflection
  for(let x=2090;x<2700;x++){
    const u=(x-2090)/610,h=(130+50*cos(x/62))*u+4*rnd()
    const y=470-h
    c.fillStyle='#193b38';c.fillRect(x,y,1,470-y)
    if(rnd()<.18){
      const z=(18+rnd()**3*200)*u
      line(x,y+10,x,y-z,'#183633',2)
      for(let k=0;k<z;k+=1.2)line(x-rnd()*k*.21,y-z+k,x+rnd()*k*.21,y-z+k+2,'#183633',2)
    }
    line(x,470,x+rnd()*60,470,'#183633',2)
    for(let k=0;k<8;k++){
      const b=470+rnd()**2*h*.7
      line(x,b,x+rnd()*38,b,'#28443e44',rnd()*2)
    }
  }
  for(let i=0;i<10;i++){
    const x=1390+i*30,y=147+sin(i*.77)*19-i*5,s=5+9*rnd()
    line(x-s,y-5,x,y,'#364544',2);line(x,y,x+s,y-8,'#364544',2)
  }
  c.fillStyle='#172924'
  c.fill(new Path2D('M1570 446 Q1640 457 1703 445 L1689 457 H1592 Z M1610 450 q4-31 41-22 l10 22Z M1673 450 l-6-23 4-6 7 12 2 17Z'))
  disc(1670,419,4,'#172924');line(1669,431,1706,461,'#172924',2)
  for(let i=0;i<50;i++){
    const y=458+rnd()**2*20,x=1580+110*rnd()
    line(x,y,x+rnd()*31,y,'#24373066')
  }
  const fade=c.createLinearGradient(0,0,1390,0)
  fade.addColorStop(0,'#f3eee3');fade.addColorStop(.36,'#f3eee3ed');fade.addColorStop(1,'#f3eee300')
  c.fillStyle=fade;c.fillRect(0,0,1390,530)
  const paper=c.getImageData(0,0,2700,530)
  for(let i=0;i<paper.data.length;i+=4){
    const n=(rnd()+rnd()-1)*25
    for(let k=0;k<3;k++)paper.data[i+k]+=n
  }
  c.putImageData(paper,0,0)
}

function tape(row) {
  const screw = (x,y) => `<g transform="translate(${x} ${y}) rotate(${x%81})">
    <circle r="9" fill="#0a0809" stroke="#ffffff38" stroke-width="2"/>
    <circle r="6" fill="url(#steel)"/><path d="M-4 0H4M0 -4V4" stroke="#332b28" stroke-width="2"/></g>`
  const reel = x => `<g transform="translate(${x} 205)"><circle r="53" stroke="#0a0a09" stroke-width="8" fill="#d2bda1"/>
    <g class="reel"><circle r="40" fill="#1b1815" stroke="#fff6d4" stroke-width="4"/>
    ${Array.from({length:6},(_,i)=>`<g transform="rotate(${i*60})"><rect x="-7" y="-42" width="14" height="14" rx="2" fill="#fcf1d7"/><circle cy="46" r="3" fill="#785c44"/></g>`).join('')}
    </g></g>`
  return `<svg viewBox="0 0 660 420" class="tape" fill="#221811">
    <defs>
      <linearGradient id="case" x2=".88" y2="1"><stop stop-color="#997453"/><stop offset=".21" stop-color="#443226"/><stop offset=".5" stop-color="#1e1816"/><stop offset=".84" stop-color="#503829"/><stop offset="1" stop-color="#191413"/></linearGradient>
      <linearGradient id="steel" x2="1" y2=".67"><stop stop-color="#5f5148"/><stop offset=".44" stop-color="#fff8e8"/><stop offset="1" stop-color="#887664"/></linearGradient>
      <linearGradient id="label" x2="1" y2=".15"><stop stop-color="#f7e9c7"/><stop offset=".59" stop-color="#d6c69f"/><stop offset="1" stop-color="#efe1bb"/></linearGradient>
      <pattern id="groove" width="4" height="5" patternUnits="userSpaceOnUse"><path d="M0 1h4" stroke="#120f0c"/><path d="M0 2h4" stroke="#ffffff1c"/></pattern>
    </defs>
    <rect x="4" y="4" width="652" height="412" rx="27" fill="url(#case)" stroke="#b6936a" stroke-width="3"/>
    <rect x="12" y="12" width="636" height="396" rx="21" fill="url(#groove)" stroke="#181413" stroke-width="4"/>
    <rect x="37" y="32" width="586" height="290" rx="25" fill="url(#label)" stroke="#100c09" stroke-width="7"/>
    <rect x="40" y="126" width="580" height="144" fill="#d55529"/>
    <path d="M40 237H620M40 260H620" stroke="#822e1b" stroke-width="11"/>
    <path d="M40 216H620" stroke="#e79340" stroke-width="17"/>
    <rect x="58" y="54" width="58" height="57" rx="5"/><text x="87" y="98" text-anchor="middle" font-size="44" font-weight="900" fill="#ecdfc1">A</text>
    <path d="M137 108H595M137 62H595" stroke="#32271d"/>
    <text x="147" y="99" font-size="35" font-family="print,serif" letter-spacing="5">灯下白</text>
    <text x="585" y="97" text-anchor="end" font-size="27" font-weight="700">EP. ${row.id}　/　${row.guest}</text>
    <rect x="108" y="142" width="444" height="126" rx="63" fill="#241e1a" stroke="#ecd8b3" stroke-width="6"/>
    <rect x="254" y="172" width="152" height="67" rx="9" fill="#a89273" stroke="#080808" stroke-width="6"/>
    <path d="M258 176h53q9 30 0 59h-53zM404 176h-28q-8 30 0 59h28z" fill="#15110e"/>
    ${reel(176)}${reel(484)}
    <text x="64" y="305" font-size="22" font-weight="900" letter-spacing="2">HANA</text>
    <text x="180" y="304" font-size="14" letter-spacing="3">NORMAL POSITION　TYPE I</text>
    <text x="596" y="306" text-anchor="end" font-size="32" font-weight="900" font-style="italic">C90</text>
    <path d="M101 414l20-76h418l20 76z" fill="url(#case)" stroke="#100c09" stroke-width="4"/>
    ${[169,227,433,491].map(x=>`<circle cx="${x}" cy="385" r="13" fill="#0c0908" stroke="#946e4c" stroke-width="3"/>`).join('')}
    ${screw(26,26)}${screw(634,26)}${screw(26,390)}${screw(634,390)}${screw(330,359)}
  </svg>`
}
