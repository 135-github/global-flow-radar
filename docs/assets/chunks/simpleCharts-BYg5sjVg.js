import{c as D,Q as X,b as A}from"../main-CCO1OXAU.js";import{i as H,b as v,a as I,f as S,e as W}from"./opening-At0w95eN.js";import{r as U,d as V,a as Q}from"./responsivePlot-kslg9fR-.js";function R(h,M){const k=(M?.cn_curve||[]).filter($=>H($.yield)),b=(M?.us_curve||[]).filter($=>H($.yield)),l=["1M","3M","6M","1Y","2Y","3Y","5Y","7Y","10Y","30Y"].filter($=>k.some(m=>m.tenor===$)||b.some(m=>m.tenor===$));if(!l.length){h.innerHTML='<div class="chart-empty">中美国债收益率曲线数据暂缺</div>';return}const r=Math.max(270,h.clientWidth||560),c=230,t={top:38,right:18,bottom:32,left:58},i=r-t.left-t.right,d=c-t.top-t.bottom,p=[...k,...b].map($=>Number($.yield)),g=D(Math.min(...p),Math.max(...p),6),_=$=>t.left+(l.length===1?i/2:$/(l.length-1)*i),w=$=>t.top+d-($-g.min)/Math.max(.05,g.max-g.min)*d,y=v("--grid")||"rgba(132,142,156,0.14)",u=v("--text-sec")||"#848E9C",F=v("--s-1")||"#2264D9",Y=v("--s-2")||"#00857F",L=g.ticks.map($=>{const m=w($);return`<line x1="${t.left}" y1="${m.toFixed(1)}" x2="${r-t.right}" y2="${m.toFixed(1)}" stroke="${y}" />
              <text x="${t.left-18}" y="${(m+4).toFixed(1)}" text-anchor="end" fill="${u}" font-size="12">${$.toFixed(2)}%</text>`}).join(""),j=($,m,N)=>{const E=Object.fromEntries(N.map(s=>[s.tenor,Number(s.yield)])),C=Object.fromEntries($.map(s=>[s.tenor,s])),o=[];let e="";return l.forEach((s,a)=>{if(!C[s])return;const B=_(a),n=Number(C[s].yield),f=w(n),x=n<E[s]||n===E[s]&&m===Y;o.push(`${B.toFixed(1)},${f.toFixed(1)}`),e+=`<circle cx="${B.toFixed(1)}" cy="${f.toFixed(1)}" r="3.6" fill="${m}"><title>${s}: ${Number(C[s].yield).toFixed(3)}%</title></circle>
               <text x="${B.toFixed(1)}" y="${(f+(x?15:-9)).toFixed(1)}" text-anchor="middle" fill="${m}" font-size="${i<300?10:12}" font-weight="600">${Number(C[s].yield).toFixed(2)}</text>`}),o.length?`<polyline fill="none" stroke="${m}" stroke-width="2" points="${o.join(" ")}" />${e}`:""},T=l.map(($,m)=>`<text x="${_(m).toFixed(1)}" y="${c-8}" text-anchor="middle" fill="${u}" font-size="12">${$}</text>`).join("");h.innerHTML=`
    <svg viewBox="0 0 ${r} ${c}" role="img" aria-label="中美主权国债收益率曲线">
      <g transform="translate(${r<420?4:t.left}, 14)">
        <rect width="10" height="3" y="-4" fill="${F}" />
        <text x="14" y="0" fill="${u}" font-size="12">美国国债${b.length?"":" (暂缺)"}</text>
        <rect x="110" width="10" height="3" y="-4" fill="${Y}" />
        <text x="124" y="0" fill="${u}" font-size="12">中国国债${k.length?"":" (暂缺)"}</text>
      </g>
      ${L}
      ${j(b,F,k)}
      ${j(k,Y,b)}
      ${T}
    </svg>`}function O(h,M,k="3M",b=!1){const z={"1M":22,"3M":66,"6M":132,"1Y":260}[k]||66,l=(M||[]).slice(-z).filter(o=>H(o.us_10y_yield)||H(o.cn_10y_yield));if(l.length<2){h.innerHTML='<div class="chart-empty">暂无足够国债历史序列</div>';return}const r=Math.max(270,h.clientWidth||580),c=235,t={top:32,right:26,bottom:30,left:54},i=r-t.left-t.right,d=c-t.top-t.bottom,p=l.map((o,e)=>t.left+e/(l.length-1)*i),g=l.map(o=>o.date),_=v("--grid")||"rgba(132,142,156,0.14)",w=v("--text-sec")||"#848E9C",y=v("--s-1")||"#2264D9",u=v("--s-2")||"#00857F",F=v("--s-1")||"#CFAF70";if(b){const o=l.map(x=>H(x.us_10y_yield)&&H(x.cn_10y_yield)?Math.round((Number(x.us_10y_yield)-Number(x.cn_10y_yield))*100):null),e=o.filter(H);if(e.length<2){h.innerHTML='<div class="chart-empty">缺少中债 10Y 真实连续序列，暂无法绘制中美利差</div>';return}const s=D(Math.min(...e),Math.max(...e),6),a=x=>t.top+d-(x-s.min)/Math.max(1,s.max-s.min)*d,B=s.ticks.map(x=>`<line x1="${t.left}" y1="${a(x).toFixed(1)}" x2="${r-t.right}" y2="${a(x).toFixed(1)}" stroke="${_}" />
                   <text x="${t.left-8}" y="${(a(x)+4).toFixed(1)}" text-anchor="end" fill="${w}" font-size="12">${x.toFixed(0)}bp</text>`).join(""),n=X(o.map((x,q)=>x==null?null:[p[q],a(x)]),g,F),f=V(g,i).map(({idx:x,text:q})=>`<text x="${p[x].toFixed(1)}" y="${c-8}" text-anchor="middle" fill="${w}" font-size="12">${q}</text>`).join("");h.innerHTML=`<svg class="simple-svg" viewBox="0 0 ${r} ${c}">
      <text x="${t.left}" y="12" fill="${F}" font-size="12" font-weight="600">US10Y − CN10Y 利差 (bp)</text>
      ${B}${n}
      <line class="crosshair-v" x1="0" y1="${t.top}" x2="0" y2="${t.top+d}" stroke="${w}" stroke-dasharray="3,3" opacity="0" />${f}</svg>`,Q(h,p,x=>`<div class="tt-date">${l[x].date}</div><div class="tt-row"><span style="color:${F}">中美利差</span><span>${o[x]!=null?`${o[x]} bp`:"—"}</span></div><div class="tt-row"><span style="color:${y}">美债10Y</span><span>${I(l[x].us_10y_yield,3,"%")}</span></div><div class="tt-row"><span style="color:${u}">中债10Y</span><span>${I(l[x].cn_10y_yield,3,"%")}</span></div>`);return}const Y=l.map(o=>H(o.us_10y_yield)?Number(o.us_10y_yield):null),L=l.map(o=>H(o.cn_10y_yield)?Number(o.cn_10y_yield):null),j=[...Y,...L].filter(H),T=D(Math.min(...j),Math.max(...j),6),$=o=>t.top+d-(o-T.min)/Math.max(.1,T.max-T.min)*d,m=T.ticks.map(o=>`<line x1="${t.left}" y1="${$(o).toFixed(1)}" x2="${r-t.right}" y2="${$(o).toFixed(1)}" stroke="${_}" />
                 <text x="${t.left-8}" y="${($(o)+4).toFixed(1)}" text-anchor="end" fill="${w}" font-size="12">${o.toFixed(2)}%</text>`).join(""),N=X(Y.map((o,e)=>o==null?null:[p[e],$(o)]),g,y),E=X(L.map((o,e)=>o==null?null:[p[e],$(o)]),g,u),C=V(g,i).map(({idx:o,text:e})=>`<text x="${p[o].toFixed(1)}" y="${c-8}" text-anchor="middle" fill="${w}" font-size="12">${e}</text>`).join("");h.innerHTML=`<svg class="simple-svg" viewBox="0 0 ${r} ${c}">
    <g transform="translate(${r<420?4:t.left}, 14)">
      <rect width="10" height="3" y="-4" fill="${y}" /><text x="14" y="0" fill="${w}" font-size="12">美债 10Y</text>
      <rect x="82" width="10" height="3" y="-4" fill="${u}" /><text x="96" y="0" fill="${w}" font-size="12">中债 10Y</text>
      <text x="${r<420?r-8:i}" y="0" text-anchor="end" fill="${w}" font-size="12">同 Y 轴 (%)</text>
    </g>
    ${m}
    ${N}
    ${E}
    <line class="crosshair-v" x1="0" y1="${t.top}" x2="0" y2="${t.top+d}" stroke="${w}" stroke-dasharray="3,3" opacity="0" />${C}</svg>`,Q(h,p,o=>{const e=l[o],s=H(e.us_10y_yield)&&H(e.cn_10y_yield)?`${Math.round((e.us_10y_yield-e.cn_10y_yield)*100)} bp`:"—";return`<div class="tt-date">${e.date}</div>
            <div class="tt-row"><span style="color:${y}">美债 10Y</span><span>${I(e.us_10y_yield,3,"%")}</span></div>
            <div class="tt-row"><span style="color:${u}">中债 10Y</span><span>${I(e.cn_10y_yield,3,"%")}</span></div>
            <div class="tt-row"><span>中美利差</span><span>${s}</span></div>`})}function tt(h,M,k="3M"){const b={"1M":22,"3M":66,"6M":132,"1Y":260}[k]||66,z=(M||[]).slice(-b),l=z.filter(a=>H(a.cn_etf_net_flow_yi));if(!l.length){h.innerHTML='<div class="chart-empty">所选区间暂无交易所官方份额净申赎数据（缺失日不补 0）。<br/><span class="muted">可切换更长区间，或查看数据源中的缺失原因。</span></div>';return}const r=Math.max(270,h.clientWidth||880),c=240,t={top:r<420?52:32,right:58,bottom:30,left:56},i=r-t.left-t.right,d=c-t.top-t.bottom;let p=0;const g=z.map(a=>H(a.cn_etf_net_flow_yi)?Number((p+=Number(a.cn_etf_net_flow_yi)).toFixed(2)):null),_=Math.max(10,...l.map(a=>Math.abs(Number(a.cn_etf_net_flow_yi))))*1.15,w=g.filter(H),y=D(Math.min(0,...w),Math.max(0,...w),5),u=i/z.length,F=z.map((a,B)=>t.left+B*u+u/2),Y=Math.min(20,Math.max(.65,u*.68)),L=t.top+d/2,j=a=>L-a/_*(d/2),T=a=>t.top+d-(a-y.min)/Math.max(1,y.max-y.min)*d,$=v("--up")||"#E05A6A",m=v("--down")||"#24B38A",N=v("--s-1")||"#CFAF70",E=v("--grid")||"rgba(132,142,156,0.14)",C=v("--text-sec")||"#848E9C",o=z.map((a,B)=>{if(!H(a.cn_etf_net_flow_yi))return"";const n=Number(a.cn_etf_net_flow_yi),f=n>=0?j(n):L,x=Math.max(2,Math.abs(j(n)-L));return`<rect x="${(F[B]-Y/2).toFixed(1)}" y="${f.toFixed(1)}" width="${Y.toFixed(1)}" height="${x.toFixed(1)}" rx="1.5" fill="${n>=0?$:m}" opacity="0.88" />`}).join(""),e=A(g.map((a,B)=>a!=null?[F[B],T(a)]:null)),s=V(z.map(a=>a.date),i).map(({idx:a,text:B})=>`<text x="${F[a].toFixed(1)}" y="${c-8}" text-anchor="middle" fill="${C}" font-size="12">${B}</text>`).join("");h.innerHTML=`<svg class="simple-svg" viewBox="0 0 ${r} ${c}">
    <g transform="translate(${r<420?4:t.left}, 14)">
      <rect width="10" height="8" y="-7" fill="${$}" rx="1" /><text x="14" y="0" fill="${C}" font-size="12">单日净流入(亿)</text>
      <rect x="115" width="10" height="8" y="-7" fill="${m}" rx="1" /><text x="129" y="0" fill="${C}" font-size="12">单日净流出(亿)</text>
      <g transform="translate(${r<420?"0 19":"232 0"})"><rect width="12" height="3" y="-4" fill="${N}" /><text x="16" y="0" fill="${C}" font-size="12">有效日累计(右轴)</text></g>
    </g>
    <line x1="${t.left}" y1="${t.top}" x2="${r-t.right}" y2="${t.top}" stroke="${E}" />
    <line x1="${t.left}" y1="${L}" x2="${r-t.right}" y2="${L}" stroke="${E}" stroke-width="1.3" />
    <line x1="${t.left}" y1="${t.top+d}" x2="${r-t.right}" y2="${t.top+d}" stroke="${E}" />
    <text x="${t.left-8}" y="${t.top+4}" text-anchor="end" fill="${C}" font-size="12">+${_.toFixed(0)}亿</text>
    <text x="${t.left-8}" y="${L+4}" text-anchor="end" fill="${C}" font-size="12">0</text>
    <text x="${t.left-8}" y="${t.top+d+4}" text-anchor="end" fill="${C}" font-size="12">-${_.toFixed(0)}亿</text>
    <text x="${r-t.right+8}" y="${t.top+4}" text-anchor="start" fill="${N}" font-size="12">${y.max.toFixed(0)}亿</text>
    <text x="${r-t.right+8}" y="${t.top+d+4}" text-anchor="start" fill="${N}" font-size="12">${y.min.toFixed(0)}亿</text>
    ${o}
    ${e?`<path d="${e}" fill="none" stroke="${N}" stroke-width="2" />`:""}
    <line class="crosshair-v" x1="0" y1="${t.top}" x2="0" y2="${t.top+d}" stroke="${C}" stroke-dasharray="3,3" opacity="0" />${s}</svg>`,Q(h,F,a=>`<div class="tt-date">${z[a].date}</div><div class="tt-row"><span>单日净申赎</span><span>${z[a].cn_etf_net_flow_yi!=null?S(z[a].cn_etf_net_flow_yi,2," 亿"):"数据暂缺"}</span></div><div class="tt-row"><span style="color:${N}">区间累计</span><span>${g[a]!=null?S(g[a],2," 亿"):"—"}</span></div>`)}function et(h,M){const k=M?.history||[];if(k.length<2){h.innerHTML='<div class="chart-empty">暂无足够历史温度序列</div>';return}const b=Math.max(270,h.clientWidth||860),z=230,l={top:b<420?52:32,right:66,bottom:28,left:38},r=b-l.left-l.right,c=z-l.top-l.bottom,t=k.map(e=>e[0]),i=k.map(e=>Number(e[1])),d=k.map(e=>Number(e[2])),p=k.map((e,s)=>l.left+s/(k.length-1)*r),g=e=>l.top+c-Math.max(0,Math.min(100,e))/100*c,_=D(Math.min(...d),Math.max(...d),5),w=e=>l.top+c-(e-_.min)/Math.max(1e-6,_.max-_.min)*c,y=v("--grid")||"rgba(132,142,156,0.14)",u=v("--text-sec")||"#848E9C",F=v("--s-1")||"#CFAF70",Y=v("--s-2")||"#5D9CEC",L=`tg-${Math.random().toString(36).slice(2,7)}`,T=[0,20,40,65,80,100].map(e=>{const s=g(e),a=e===20||e===80?'stroke-dasharray="4,3"':"";return`<line x1="${l.left}" y1="${s.toFixed(1)}" x2="${b-l.right}" y2="${s.toFixed(1)}" stroke="${y}" ${a} />
              <text x="${l.left-8}" y="${(s+3.5).toFixed(1)}" text-anchor="end" fill="${u}" font-size="12">${e}</text>`}).join(""),$=d[d.length-1]<20?3:d[d.length-1]<1e3?2:0,m=_.ticks.map(e=>{const s=w(e);return s<l.top-2||s>l.top+c+2?"":`<text x="${b-l.right+8}" y="${(s+3.5).toFixed(1)}" text-anchor="start" fill="${Y}" font-size="12">${e.toFixed($)}</text>`}).join(""),N=A(i.map((e,s)=>[p[s],g(e)])),E=`${N} L ${p[p.length-1].toFixed(1)} ${(l.top+c).toFixed(1)} L ${p[0].toFixed(1)} ${(l.top+c).toFixed(1)} Z`,C=A(d.map((e,s)=>[p[s],w(e)])),o=V(t,r).map(({idx:e,text:s})=>`<text x="${p[e].toFixed(1)}" y="${z-7}" text-anchor="middle" fill="${u}" font-size="12">${W(s)}</text>`).join("");h.innerHTML=`<svg class="simple-svg" viewBox="0 0 ${b} ${z}" role="img" aria-label="近1年5因子市场温度与标的走势对照">
    <defs>
      <linearGradient id="${L}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${F}" stop-opacity="0.22" />
        <stop offset="100%" stop-color="${F}" stop-opacity="0.01" />
      </linearGradient>
    </defs>
    <g transform="translate(${b<420?4:l.left}, 14)">
      <rect width="12" height="3" y="-4" fill="${F}" /><text x="16" y="0" fill="${u}" font-size="12">5因子温度分 (左轴 0–100)</text>
      <g transform="translate(${b<420?"0 19":"174 0"})"><rect width="12" height="3" y="-4" fill="${Y}" /><text x="16" y="0" fill="${u}" font-size="12">${W(M.id)} 收盘价 (右轴)</text></g>
    </g>
    ${T}
    ${m}
    <path d="${E}" fill="url(#${L})" />
    <path d="${C}" fill="none" stroke="${Y}" stroke-width="1.5" opacity="0.82" />
    <path d="${N}" fill="none" stroke="${F}" stroke-width="2.1" />
    <line class="crosshair-v" x1="0" y1="${l.top}" x2="0" y2="${l.top+c}" stroke="${u}" stroke-dasharray="3,3" opacity="0" />
    ${o}
  </svg>`,Q(h,p,e=>{const s=i[e],a=s<20?"极低温度区":s<40?"偏低温度区":s<65?"中性温度区":s<80?"偏高温度区":"高温区";return`<div class="tt-date">${W(t[e])}</div>
            <div class="tt-row"><span style="color:${F}">5因子温度</span><span><strong>${s.toFixed(1)} 分</strong> (${a})</span></div>
            <div class="tt-row"><span style="color:${Y}">${W(M.id)} 收盘</span><span>${I(d[e],$)}</span></div>`})}function ot(h,M,k="1Y",b="norm"){const z=M?.series_1y||[],l={"1M":22,"3M":66,"6M":132,"1Y":252}[k]||252,r=z.slice(-l);if(r.length<2){h.innerHTML='<div class="chart-empty">暂无足够股债历史对照序列</div>';return}const c=Math.max(270,h.clientWidth||860),t=245,i={top:c<420?52:32,right:28,bottom:28,left:60},d=c-i.left-i.right,p=t-i.top-i.bottom,g=r.map(n=>n[0]),_=r.map((n,f)=>i.left+f/(r.length-1)*d),w=v("--grid")||"rgba(132,142,156,0.14)",y=v("--text-sec")||"#848E9C",u=v("--s-1")||"#2264D9",F=v("--s-2")||"#5D9CEC",Y=v("--s-1")||"#CFAF70";if(b==="ratio"){const n=r.map(P=>Number(P[3])),f=D(Math.min(...n),Math.max(...n),6),x=P=>i.top+p-(P-f.min)/Math.max(1e-6,f.max-f.min)*p,q=n[n.length-1]<1?4:2,Z=f.ticks.map(P=>{const G=x(P);return G<i.top-2||G>i.top+p+2?"":`<line x1="${i.left}" y1="${G.toFixed(1)}" x2="${c-i.right}" y2="${G.toFixed(1)}" stroke="${w}" />
                <text x="${i.left-8}" y="${(G+4).toFixed(1)}" text-anchor="end" fill="${y}" font-size="12">${P.toFixed(q)}</text>`}).join(""),J=A(n.map((P,G)=>[_[G],x(P)])),K=V(g,d).map(({idx:P,text:G})=>`<text x="${_[P].toFixed(1)}" y="${t-7}" text-anchor="middle" fill="${y}" font-size="12">${W(G)}</text>`).join("");h.innerHTML=`<svg class="simple-svg" viewBox="0 0 ${c} ${t}" role="img" aria-label="股债相对比值走势">
      <g transform="translate(${c<420?4:i.left}, 14)">
        <rect width="12" height="3" y="-4" fill="${Y}" />
        <text x="16" y="0" fill="${y}" font-size="12">价格比值 ${W(M.formula)}<tspan${c<420?' x="16" dy="19"':""}>（当前 3 年分位 ${I(M.percentile_3y,1,"%")}）</tspan></text>
      </g>
      ${Z}
      <path d="${J}" fill="none" stroke="${Y}" stroke-width="2.1" />
      <line class="crosshair-v" x1="0" y1="${i.top}" x2="0" y2="${i.top+p}" stroke="${y}" stroke-dasharray="3,3" opacity="0" />
      ${K}
    </svg>`,Q(h,_,P=>`<div class="tt-date">${W(g[P])}</div>
      <div class="tt-row"><span style="color:${Y}">${W(M.formula)}</span><span><strong>${n[P].toFixed(q)}</strong></span></div>
      <div class="tt-row"><span>区间起点比值</span><span>${n[0].toFixed(q)} (${S((n[P]-n[0])/n[0]*100,2,"%")})</span></div>`);return}const L=Number(r[0][1])||100,j=Number(r[0][2])||100,T=r.map(n=>Number(n[1])/L*100),$=r.map(n=>Number(n[2])/j*100),m=[...T,...$],N=D(Math.min(...m),Math.max(...m),6),E=n=>i.top+p-(n-N.min)/Math.max(.1,N.max-N.min)*p,C=N.ticks.map(n=>{const f=E(n);return f<i.top-2||f>i.top+p+2?"":`<line x1="${i.left}" y1="${f.toFixed(1)}" x2="${c-i.right}" y2="${f.toFixed(1)}" stroke="${w}" />
              <text x="${i.left-8}" y="${(f+4).toFixed(1)}" text-anchor="end" fill="${y}" font-size="12">${n.toFixed(1)}</text>`}).join(""),o=E(100),e=o>=i.top&&o<=i.top+p?`<line x1="${i.left}" y1="${o.toFixed(1)}" x2="${c-i.right}" y2="${o.toFixed(1)}" stroke="${y}" stroke-dasharray="3,3" opacity="0.45" />`:"",s=A(T.map((n,f)=>[_[f],E(n)])),a=A($.map((n,f)=>[_[f],E(n)])),B=V(g,d).map(({idx:n,text:f})=>`<text x="${_[n].toFixed(1)}" y="${t-7}" text-anchor="middle" fill="${y}" font-size="12">${W(f)}</text>`).join("");h.innerHTML=`<svg class="simple-svg" viewBox="0 0 ${c} ${t}" role="img" aria-label="股债归一化收益对照">
    <g transform="translate(${c<420?4:i.left}, 14)">
      <rect width="12" height="3" y="-4" fill="${u}" /><text x="16" y="0" fill="${y}" font-size="12">权益 ${W(M.eq_id)}</text>
      <rect x="115" width="12" height="3" y="-4" fill="${F}" /><text x="131" y="0" fill="${y}" font-size="12">国债 ${W(M.bd_id)}</text>
      <text x="${c<420?16:d}" y="${c<420?19:0}" text-anchor="${c<420?"start":"end"}" fill="${y}" font-size="12">视口首日=100</text>
    </g>
    ${C}
    ${e}
    <path d="${s}" fill="none" stroke="${u}" stroke-width="2" />
    <path d="${a}" fill="none" stroke="${F}" stroke-width="2" />
    <line class="crosshair-v" x1="0" y1="${i.top}" x2="0" y2="${i.top+p}" stroke="${y}" stroke-dasharray="3,3" opacity="0" />
    ${B}
  </svg>`,Q(h,_,n=>{const f=T[n]-100,x=$[n]-100;return`<div class="tt-date">${W(g[n])}</div>
            <div class="tt-row"><span style="color:${u}">权益 ${W(M.eq_id)}</span><span>${T[n].toFixed(1)} (${S(f,2,"%")})</span></div>
            <div class="tt-row"><span style="color:${F}">国债 ${W(M.bd_id)}</span><span>${$[n].toFixed(1)} (${S(x,2,"%")})</span></div>
            <div class="tt-row"><span>相对差 (股−债)</span><span>${S(f-x,2,"%")}</span></div>`})}const st=U(R),nt=U(O),it=U(tt),lt=U(et),at=U(ot);export{at as renderEquityBondChart,it as renderEtfFlowChart,lt as renderTemperatureHistoryChart,st as renderYieldCurveChart,nt as renderYieldHistoryChart};
