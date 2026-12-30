// Screen-print covers. Shared geometry keeps the eight subjects in one family.
function cover(id) {
  const rep=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('')
  const dot=(x,y,r,f)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`
  const burst=(x,y,r,f)=>`<g transform="translate(${x} ${y})">${rep(16,i=>`<path transform="rotate(${i*22.5})" d="M-11 4L0 -${r} 11 4" fill="${f}"/>`)}</g>`
  const black='#171924',paper='#fff2d3',blue='#184bd2',red='#fa5026'
  const designs={
    65:['#f86239',`<path fill="#ffab65" d="M0 0h237L0 191z"/>${dot(374,153,145,black)}
      ${rep(17,i=>`<circle cx="374" cy="153" r="${63+i*4.5}" stroke="#565260" stroke-width=".9" fill="none"/>`)}
      ${dot(374,153,54,paper)}${dot(374,153,9,black)}${burst(208,171,61,'#ffcf46')}
      <path d="M524 -5v94l-54 69" fill="none" stroke="${paper}" stroke-width="10"/>
      <path d="M487 135l-28 36" stroke="#d3a4f5" stroke-width="21"/>`],
    64:[blue,`${dot(389,117,101,'#fcd04d')}<path d="M90 260h498V12H476v46h-72v45h-72v45h-72v45h-72v45H90z" fill="${paper}"/>
      ${rep(6,i=>`<path fill="#95b8fd" d="M${188+72*i} ${193-45*i}l91 80v200h-91z"/>`)}
      <path fill="${black}" d="M338 99l9-47 15-1 16 48h-15l-9-26-5 26zM345 61l-22-9 6-8 20 6 23-18 6 4-20 24z"/>${dot(350,38,10,black)}
      ${burst(193,90,31,'#b6e2fe')}`],
    63:['#b1d4be',`${dot(224,104,53,red)}
      ${rep(6,i=>`<path d="M${244+i*44} 270v-110a102 102 0 0 1 204 0v114" stroke="${black}" stroke-width="34" fill="none" transform="translate(0 ${-i*11})"/>`)}
      <path d="M0 205L600 154V260H0" fill="${paper}"/>
      ${rep(8,i=>`<path d="M${262+i*43} ${183-i*3.5}l-140 90h41l133-93" fill="#41876c"/>`)}`],
    62:['#f9ca65',`<g transform="rotate(-28 365 143)"><rect x="205" y="76" width="348" height="153" rx="78" fill="${black}"/><rect x="205" y="57" width="348" height="153" rx="78" fill="#d85723"/>
      ${rep(4,i=>`<path d="M${260+i*65} 65q54 36 51 97q-49-25-51-97" fill="${paper}"/>`)}</g>
      ${burst(192,121,30,paper)}${burst(505,177,43,paper)}`],
    61:['#c9b4ec',`${rep(3,i=>`<g transform="translate(${228+119*i} ${101+56*(i%2)}) rotate(${i*42-40})">
      <ellipse rx="79" ry="96" cx="13" cy="10" fill="${black}"/><ellipse rx="79" ry="96" fill="#ffcc42" stroke="${black}" stroke-width="4"/><ellipse rx="68" ry="85" fill="none" stroke="${black}" stroke-width="2"/>
      ${burst(0,0,53,red)}</g>`)}`],
    59:['#eb9eb2',`<path d="M96 260L399 0h100L290 260" fill="#ed6238"/>${rep(8,i=>`<rect x="${160+i*32}" y="${138-i*15}" width="139" height="155" rx="12" fill="${i%2?blue:paper}" stroke="${black}" stroke-width="3"/>`)}${burst(453,112,51,paper)}`],
    56:['#183d51',`${dot(327,112,94,'#fdba4a')}${rep(14,i=>`<path d="M0 ${128+i*12}q117 -53 264 0t336 -24" fill="none" stroke="#69c2c7" stroke-width="7"/>`)}<path d="M347 270l68-241h26l66 241M382 117h89M369 159h120M353 205h146" stroke="${black}" stroke-width="13" fill="none"/>`],
    55:['#80c9de',`${dot(357,142,123,blue)}${rep(6,i=>`<ellipse rx="${13+i*22}" ry="123" cx="357" cy="142" stroke="${paper}" stroke-width="2" fill="none" transform="rotate(32 357 142)"/>`)}
      <path d="M100 220L543 44 418 213l-83-54-67 45 46-61z" fill="#ff592e"/><path d="M314 143L543 44 335 159l-67 45z" fill="${paper}"/>`]
  }
  const [bg,art]=designs[id]
  return `<svg class="print" viewBox="0 0 600 260" aria-hidden="true"><rect width="600" height="260" fill="${bg}"/>${art}
  <g fill="${['64','56'].includes(id)?paper:black}"><text x="28" y="45" font-size="17" letter-spacing="3" font-weight="700">HANA / EP</text>
  <text x="23" y="125" font-size="88" letter-spacing="-5" font-weight="900">${id}</text></g></svg>`
}
