const H=(k,j)=>((Math.imul(k*7919+j*104729+13,2654435761)>>>15)&1)?1:-1;
const mixd=(v,k)=>{let s=0;for(let j=0;j<D;j++)s+=v[j]*H(k,j);return s};
function rune(v,x,y,h,t){
 const g=[];for(let r=0;r<3;r++)for(let c=0;c<2;c++){g.push([c-1,r-1,c,r-1]);g.push([r-1,c-1,r-1,c])}for(let r=0;r<2;r++)for(let c=0;c<2;c++){g.push([c-1,r-1,c,r]);g.push([c,r-1,c-1,r])}
 const s=g.map((q,k)=>[mixd(v,k),q,k]).sort((a,b)=>b[0]-a[0]).slice(0,5+(mixd(v,40)>0?1:0)),co=Math.cos(t),si=Math.sin(t),W=h*.62,P=(a,b)=>(x+a*W*co-b*h*si).toFixed(1)+' '+(y+a*W*si+b*h*co).toFixed(1);
 return s.map(([,q,k])=>{const b=mixd(v,50+k)*.9,mx=(q[0]+q[2])/2-(q[3]-q[1])*b*.5,my=(q[1]+q[3])/2+(q[2]-q[0])*b*.5;return`M${P(q[0],q[1])}Q${P(mx,my)} ${P(q[2],q[3])}`}).join('')}
function draw(svg,p,cv,up=4){
 svg.replaceChildren();const h=Math.round((Math.atan2(cv[4],cv[3])/T+1)*360)%360,A='var(--ink)',B=`hsl(${h} 85% 78%)`,C=`hsl(${(h+50+uni(cv,19)*200)%360} 75% 80%)`,BG='var(--bg)',f=x=>x.toFixed(1);
 const G=document.createElementNS(NS,'g');svg.append(G);
 const add=(t,a,to=G)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);to.append(e)},P=(r,t)=>[200+r*Math.sin(t),200-r*Math.cos(t)];
 const line=(d,c,w,x)=>add('path',{d,fill:'none',stroke:c,'stroke-width':w,...x}),path=(fn,c,w,x,N=720)=>{let d='';for(let i=0;i<=N;i++){const t=i/N*T,q=P(fn(t),t);d+=(i?'L':'M')+f(q[0])+' '+f(q[1])}line(d+'Z',c,w,x)};
 const circ=(x,y,r,c,w,o)=>add('circle',{cx:f(x),cy:f(y),r:f(r),fill:'none',stroke:c,'stroke-width':w,...o}),pts=(R,n,o)=>Array.from({length:n},(_,i)=>P(R,i/n*T+o)),poly=(R,n,o,c,w,x)=>add('polygon',{points:pts(R,n,o).map(q=>q.map(f).join()).join(' '),fill:'none',stroke:c,'stroke-width':w,...x});
 const z=(v,j)=>v[j]/SD[j],k=shape(p[0].v);
 {const v=p[0].v,m=5+pick(v,11,6),g=uni(v,12),wob=t=>{let s=0;for(let i=1;i<5;i++)s+=z(v,23+i)*Math.cos(m*i*t);return 3*Math.tanh(s/2)};
  if(k===0){const r=1+pick(v,5,3);circ(200,200,187,A,2);for(let i=0;i<r;i++)circ(200,200,178-i*(7+g*6),A,.8,i%2?{'stroke-dasharray':`${2+g*8} 4`}:{})}
  if(k===1){const c=2+pick(v,20,3);for(let i=0;i<c;i++)poly(188-i*2,m,i*Math.PI/m*(c===3?2/3:1),A,i?.8:2)}
  if(k===2)for(const o of[0,6])path(t=>153-o+wob(t)+(24+g*10)*Math.pow(Math.abs(Math.sin(m*t/2)),.6+uni(v,21)),A,o?.8:1.8);
  if(k===3){circ(200,200,188,A,1.8);const o=13+g*2.5;circ(200+o,200-o,188-o*1.42,A,1.2);const n=3+pick(v,20,6);for(let i=0;i<n;i++){const q=P(166,Math.PI*(1.02+.46*i/(n-1)));circ(...q,3+uni(v,24+i%6)*5,A,1)}}
  if(k===4){const n=m*(2+pick(v,20,3));path(t=>169+(6+g*8)*Math.max(-1,Math.min(1,(1.5+uni(v,21)*5)*Math.sin(n*t))),A,1.8);circ(200,200,153,A,.7)}
  if(k===5){for(const o of[0,8])add('rect',{x:62+o,y:4+o,width:276-2*o,height:392-2*o,rx:uni(v,21)>.6?18-o:0,fill:'none',stroke:A,'stroke-width':o?.8:2});let d='';for(let i=0;i<8;i++)for(const y of[34,366]){const w=v.map((x,j)=>x*H(i+(y>99?9:1),j)+x*.5);d+=rune(w,92+i*31,y,12,0)}line(d,A,1.5)}
  if(k===6){circ(200,200,150,A,1.8);const r=12+g*7,t=pick(v,20,4);for(let i=0;i<m;i++){const o=i/m*T,q=P(168,o);circ(...q,r,A,1.4,{fill:BG});if(t===0)circ(...q,r*.5,A,.8);if(t===1)add('circle',{cx:q[0],cy:q[1],r:r*.4,fill:A});if(t>1){const n=t+1;add('polygon',{points:Array.from({length:n},(_,j)=>{const e=j/n*T+o;return f(q[0]+r*.75*Math.sin(e))+','+f(q[1]-r*.75*Math.cos(e))}).join(' '),fill:'none',stroke:A,'stroke-width':.9})}}}
  if(k===7)for(const o of[0,1])path(t=>{const x=(m*(2+(uni(v,20)>.5))*t/T+o*.5)%1;return 150+(o?20:36)*Math.pow(1-x,.8+uni(v,21)*1.8)+(o?0:wob(t)*.5)},A,o?.8:1.7);
  
  if(k===8){const n=2+pick(v,20,2);for(let i=0;i<n;i++){const o=i*5;add('rect',{x:48+o,y:48+o,width:304-2*o,height:304-2*o,rx:uni(v,21)*24,fill:'none',stroke:A,'stroke-width':i?.8:2})}for(const[x,y]of[[62,62],[338,62],[62,338],[338,338]]){circ(x,y,16+g*6,A,1.4,{fill:BG});circ(x,y,6+g*5,A,.8)}}
  if(k===9){const n=m*(1+pick(v,20,3)),a=6+g*9;for(let i=0;i<2+pick(v,21,2);i++)path(t=>168+a*Math.sin(n*t+i*T/(2+pick(v,21,2))),A,i?1:1.6)}
  if(k===10){const n=m*3,q=T/n;for(let i=0;i<n;i++){const c=P(168,i*q);circ(...c,i%2?17:12+g*4,A,1.3)}}
  if(k===11){const n=m*(5+pick(v,20,4)),w=.05+uni(v,21)*.22;circ(200,200,150,A,1.4);let d='';for(let i=0;i<n;i++){const t=i/n*T,l=170+18*Math.abs(Math.cos(m*t/2)),a=P(150,t),b=P(162,t+w*.3),c=P(l,t+w);d+=`M${a.map(f)}Q${b.map(f)} ${c.map(f)}`}line(d,A,1.1)}
  if(k===12){const n=m+pick(v,20,5),w=.35+uni(v,21)*.9;circ(200,200,149,A,1.4);let d='';for(let i=0;i<n;i++)for(let j=0;j<=24;j++){const e=j/24,q=P(149+40*e,i/n*T+w*Math.sqrt(e));d+=(j?'L':'M')+q.map(f)}line(d,A,1.6)}
  if(k===13)for(const o of[0,1]){const n=m+2,q=[];for(let i=0;i<n*2;i++)q.push(P(i%2?151:190-o*14,i*Math.PI/n+(o?Math.PI/n*(uni(v,21)>.5):0)));line('M'+q.map(a=>a.map(f)).join('L')+'Z',A,o?.8:1.8)}
  if(k===14){circ(200,200,151,A,1.8);const n=3+pick(v,20,4);for(let i=0;i<n;i++){const t=i/n*T,w=.13+g*.1;line(`M${P(151,t-w).map(f)}L${P(178,t-w).map(f)}Q${P(200,t).map(f)} ${P(178,t+w).map(f)}L${P(151,t+w).map(f)}`,A,1.5);line(`M${P(151,t-w*.5).map(f)}L${P(174,t-w*.5).map(f)}M${P(151,t+w*.5).map(f)}L${P(174,t+w*.5).map(f)}`,A,.8)}}
  if(k===15){const n=m*(2+pick(v,20,3));path(t=>164+5*Math.sin(m*t),A,1.8);let d='';for(let i=0;i<n;i++){const t=i/n*T,b=164+5*Math.sin(m*t),o=i%2?1:-1;d+=`M${P(b,t-.045).map(f)}L${P(b+o*(9+g*10),t+.03).map(f)}L${P(b,t+.045).map(f)}`}line(d,A,1.2)}
  if(k!==5&&k!==6&&k!==3&&k<8){const e=pick(v,17,6),n=m*(1+pick(v,18,3)),o=Math.PI/n;if(e)for(let i=0;i<n;i++){const t=i/n*T+o,q=P(159,t);if(e===1)circ(...q,2.6,A,1);if(e===2)add('circle',{cx:q[0],cy:q[1],r:2.2,fill:A});if(e>2){const a=P(151,t-(e===3?0:.045)),b=P(e===5?164:160,t),c=P(151,t+(e===3?0:.045));line(e===3?`M${a.map(f)}L${P(163,t).map(f)}`:`M${a.map(f)}L${b.map(f)}L${c.map(f)}`+(e===5?'Z':''),A,1)}}}
 }
 if(k===5)G.setAttribute('transform','translate(200 200)');
 const G2=document.createElementNS(NS,'g');if(k===5){G.removeAttribute('transform');G2.setAttribute('transform','translate(200 200) scale(.84) translate(-200 -200)')}svg.append(G2);const add0=G;
 const on=fn=>{const s=[...add0.childNodes].length;fn();[...add0.childNodes].slice(s).forEach(e=>G2.append(e))};
 if(up<2)return;const v1=p[1].v,n=cor(v1),R=93,o1=(uni(v1,10)-.5)*T/n,V=pts(R,n,o1);
 on(()=>{const v=v1,mx=Math.floor((n-1)/2),sk=1+pick(v,7,mx),bu=Math.tanh(z(v,33)/1.6)*.55;
  const lace=(s,r,c,w,b)=>{const q=pts(r,n,o1);let d='';q.forEach((a,i)=>{const e=q[(i+s)%n],x=(a[0]+e[0])/2,y=(a[1]+e[1])/2;d+=`M${a.map(f)}Q${f(x+(200-x)*b)} ${f(y+(200-y)*b)} ${e.map(f)}`});line(d,c,w)};
  lace(sk,R,A,1.4,bu);for(let s=1;s<=Math.floor(n/2);s++)if(s!==sk&&z(v,28+s)>.45)lace(s,R,A,.6,-bu*.6);
  if(z(v,36)>0)lace(1+pick(v,37,mx),R*(.45+.3*uni(v,38)),A,.8,bu*.5);if(z(v,39)>.6)line(V.map(q=>`M200 200L${q.map(f)}`).join(''),A,.5);if(z(v,8)>0)poly(R,n,o1+Math.PI/n,A,.6);if(z(v,34)>0)circ(200,200,R,A,.7);
  spokes(line,P,f,z,cv,B);circ(200,200,110,B,.4)});
 if(up<3)return;svg.dataset.crest=G2.childNodes.length;on(()=>{const v=p[2].v,c=pick(v,40,6),u=j=>uni(v,j),q=2+pick(v,41,7);
  if(c===0){const L=2+pick(v,13,3);for(let g=0;g<L;g++)path(t=>{let w=0;for(let i=0;i<5;i++){const j=44+g*10+i*2;w+=z(v,j)*Math.cos(q*(i+1)*t)+z(v,j+1)*Math.sin(q*(i+1)*t)}return 16+g*11+8*Math.tanh(w/2.8)},B,1.3)}
  if(c===1){const a=2+pick(v,42,5),b=a+1+2*pick(v,43,4),l=.4+u(44)*.9,N=1400;for(const s of[1,.55]){let d='';for(let i=0;i<=N;i++){const t=i/N*T*a,e=b/a,x=Math.cos(t)+l*Math.cos(e*t),y=Math.sin(t)-l*Math.sin(e*t),r=52*s/(1+l);d+=(i?'L':'M')+f(200+x*r)+' '+f(200+y*r)}line(d,B,s===1?1.1:.8)}}
  if(c===2){const n=3+pick(v,42,5),c=5+pick(v,43,6),w=(u(44)-.5)*.7;for(let i=0;i<c;i++)poly(54*Math.pow(.8+.08*u(45),i),n,i*w,B,1.1)}
  if(c===3)for(let g=0;g<2+pick(v,42,2);g++){const m=q+pick(v,46+g,3),R=54-g*17,wd=.25+u(48+g)*.6;let d='';for(let i=0;i<m;i++){const t=i/m*T+g*Math.PI/m,a=P(R*.62,t-wd/m*3),b=P(R,t),e=P(R*.62,t+wd/m*3);d+=`M200 200Q${a.map(f)} ${b.map(f)}Q${e.map(f)} 200 200`}line(d,B,1.2)}
  if(c===4)for(let g=0;g<5;g++){const n=q+2+pick(v,50+g,4)*(g>1?2:1),r=10+g*11;for(let i=0;i<n;i++){const s=P(r,i/n*T+u(60+g)*T/n),a=1+3.6*u(66+(g*3+i)%30%(D-66));z(v,55+g)>0?add('circle',{cx:f(s[0]),cy:f(s[1]),r:f(a),fill:B}):circ(...s,a,B,1)}}
  if(c===5){const m=2+pick(v,42,6),tw=1.2+u(43)*4.5,s=z(v,44)>0?1:-1;for(let i=0;i<m;i++){let d='';for(let j=0;j<=70;j++){const e=j/70,t=i/m*T+s*e*tw,a=P(5+50*e+3*Math.sin(e*(8+20*u(45)))*u(46),t);d+=(j?'L':'M')+a.map(f)}line(d,B,1.3)}circ(200,200,56,B,.6)}});
 if(up<4)return;on(()=>{const v=p[3].v,o=pick(v,14,10),r=7+uni(v,16)*5,S={fill:BG,stroke:C,'stroke-width':1.5};
  const ng=(x,y,n,r,t,s=1)=>add('polygon',{points:Array.from({length:n*(s<1?2:1)},(_,i)=>{const e=i/(n*(s<1?2:1))*T+t,q=s<1&&i%2?r*s:r;return f(x+q*Math.sin(e))+','+f(y-q*Math.cos(e))}).join(' '),...S});
  V.forEach(([x,y],i)=>{const t=i/n*T+o1,c=(r,g)=>add('circle',{cx:f(x),cy:f(y),r:f(r),...S,...g});
   if(o===0)c(r);if(o===1)ng(x,y,4,r,t);if(o===2){c(r);c(r*.35,{fill:C})}if(o===3)ng(x,y,3,r*1.15,t);if(o===4){let d='';for(const e of[-.13,0,.13])d+=`M${P(R-13,t+e).map(f)}L${P(R+8,t+e).map(f)}`;line(d,C,1.7)}if(o===5){c(r*.8);line(`M${f(x-r*1.4)} ${f(y)}h${f(r*2.8)}M${f(x)} ${f(y-r*1.4)}v${f(r*2.8)}`,C,1.3)}
   if(o===6)ng(x,y,4+pick(v,15,4),r*1.2,t,.45);if(o===7){c(r);const q=P(R+r*.45,t);add('circle',{cx:f(q[0]),cy:f(q[1]),r:f(r*.75),fill:BG,stroke:C,'stroke-width':1})}if(o===8){ng(x,y,6,r*1.1,t);ng(x,y,3,r*.7,t)}if(o===9)for(const e of[-1,0,1]){const q=P(R+(e?0:5),t+e*.09);add('circle',{cx:f(q[0]),cy:f(q[1]),r:f(r*.36),fill:C})}});
  circ(200,200,145,C,1);circ(200,200,121,C,.8);const L=[...new Set(p.map(x=>x.v))],c=Math.ceil((10+pick(v,22,4)*2)/L.length)*L.length;let d='';for(let i=0;i<c;i++){const t=i/c*T,q=P(133,t);d+=rune(L[i%L.length],q[0],q[1],8.5,t)}line(d,C,1.4,{'stroke-linecap':'round'})})
}

function spokes(line,P,f,z,cv,B){const n=D/3|0;for(let g=0;g<3;g++){let d='';const r=[116,110,104][g];for(let i=0;i<n;i++){const t=(i+g/3)/n*T,a=P(r,t),b=P(r+Math.max(-1,Math.min(1,z(cv,g*n+i)/2.2))*4.5,t);d+=`M${a.map(f)}L${b.map(f)}`}line(d,B,1.05)}}
function spell(svg,vs,ed,cv,step){
 draw(svg,[{v:vs[0]},{v:vs[0]},{v:cv},{v:vs[vs.length-1]}],cv,1);
 const G=document.createElementNS(NS,'g');svg.append(G);if(shape(vs[0])===5)G.setAttribute('transform','translate(200 200) scale(.84) translate(-200 -200)');
 const f=x=>x.toFixed(1),z=(v,j)=>v[j]/SD[j],h=Math.round((Math.atan2(cv[4],cv[3])/T+1)*360)%360,B=`hsl(${h} 85% 78%)`,C=`hsl(${(h+50+uni(cv,19)*200)%360} 75% 80%)`;
 const add=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);G.append(e)},line=(d,c,w,x)=>add('path',{d,fill:'none',stroke:c,'stroke-width':w,...x}),P=(r,t)=>[200+r*Math.sin(t),200-r*Math.cos(t)];
 spokes(line,P,f,z,cv,B);for(const r of[145,123])add('circle',{cx:200,cy:200,r,fill:'none',stroke:C,'stroke-width':1});
 {const c=Math.ceil((12+pick(cv,22,4)*2)/vs.length)*vs.length;let d='';for(let i=0;i<c;i++){const t=i/c*T,q=P(134,t);d+=rune(vs[i%vs.length],q[0],q[1],8.5,t)}line(d,C,1.4,{'stroke-linecap':'round'})}
 const k=vs.length,gap=vs.map((v,i)=>Math.acos(Math.max(-1,Math.min(1,dot(v,vs[(i+1)%k]))))+.35),S=gap.reduce((a,b)=>a+b,0);let t=(uni(vs[0],10)-.5)*1.2;const at=vs.map((v,i)=>{const q=t;t+=gap[i]/S*T;return q}),N=at.map(a=>P(78,k===1?0:a));
 if(step>=ed.length+1){const g=document.createElementNS(NS,'svg');g.setAttribute('viewBox','0 0 400 400');draw(g,[{v:cv},{v:cv},{v:cv},{v:cv}],cv,3);const c=[...g.lastChild.childNodes],m=+g.dataset.crest;const w=document.createElementNS(NS,'g');w.setAttribute('transform',`translate(200 200) scale(${k===1?1.2:.86}) translate(-200 -200)`);c.slice(m).forEach(e=>w.append(e));G.append(w)}
 ed.slice(0,step).forEach((e,i)=>{const a=N[i],b=N[i+1],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy),nx=-dy/L,ny=dx/L,n=e.k==='無'?1:1+Math.floor(e.s/24);
  if(e.k==='無')line(`M${a.map(f)}L${b.map(f)}`,'var(--ink)',1,{'stroke-dasharray':'2 6',opacity:.7});
  if(e.k==='共')for(let j=0;j<n;j++){const o=(j-(n-1)/2)*17+(z(cv,60+i)*6);line(`M${a.map(f)}Q${f((a[0]+b[0])/2+nx*o*1.6)} ${f((a[1]+b[1])/2+ny*o*1.6)} ${b.map(f)}`,'#ffd36e',1.3)}
  if(e.k==='反')for(let j=0;j<Math.ceil(n/2);j++){const m=7+j*4+Math.floor(uni(cv,70+i)*4),A=4+e.s/14-j*2;let d=`M${a.map(f)}`;for(let q=1;q<m;q++){const u=q/m,o=(q%2?1:-1)*A*(.6+.8*uni(cv,80+(q*7+j*31+i*53)%200));d+=`L${f(a[0]+dx*u+nx*o)} ${f(a[1]+dy*u+ny*o)}`}line(d+`L${b.map(f)}`,'#ff8f7d',j?1:1.8)}});
 vs.forEach((v,i)=>{const[x,y]=N[i],n=cor(v),r=20;add('circle',{cx:f(x),cy:f(y),r,fill:'var(--bg)',stroke:'var(--ink)','stroke-width':i===k-1?2.6:1.5});let d='';for(let j=0;j<n;j++){const o=j/n*T+uni(v,10)*T;d+=(j?'L':'M')+f(x+r*Math.sin(o))+' '+f(y-r*Math.cos(o))}line(d+'Z',B,.8);line(rune(v,x,y,9.5,0),C,1.7,{'stroke-linecap':'round'})})}
