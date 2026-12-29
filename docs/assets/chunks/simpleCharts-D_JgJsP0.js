import{c as q,d as I,f as W,b as S,R as U}from"../main-UF38TebM.js";import{b as v,e as A,a as V,i as H,f as R}from"./opening-a4xEWcXw.js";function K(f,M){if(!f)return;const k=(M?.cn_curve||[]).filter(a=>H(a.yield)),T=(M?.us_curve||[]).filter(a=>H(a.yield)),n=["1M","3M","6M","1Y","2Y","3Y","5Y","7Y","10Y","30Y"].filter(a=>k.some(u=>u.tenor===a)||T.some(u=>u.tenor===a));if(!n.length){f.innerHTML='<div class="chart-empty">中美国债收益率曲线数据暂缺</div>';return}const d=560,p=230,t={top:24,right:24,bottom:30,left:48},l=d-t.left-t.right,c=p-t.top-t.bottom,$=[...k,...T].map(a=>Number(a.yield)),m=q(Math.min(...$),Math.max(...$),6),_=a=>t.left+(n.length===1?l/2:a/(n.length-1)*l),F=a=>t.top+c-(a-m.min)/Math.max(.05,m.max-m.min)*c,y=v("--grid")||"rgba(132,142,156,0.14)",g=v("--text-sec")||"#848E9C",w=v("--s-2")||"#5D9CEC",z=v("--s-3")||"#E05A6A",L=m.ticks.map(a=>{const u=F(a);return`<line x1="${t.left}" y1="${u.toFixed(1)}" x2="${d-t.right}" y2="${u.toFixed(1)}" stroke="${y}" />
              <text x="${t.left-8}" y="${(u+4).toFixed(1)}" text-anchor="end" fill="${g}" font-size="10">${a.toFixed(2)}%</text>`}).join(""),B=(a,u)=>{const b=Object.fromEntries(a.map(o=>[o.tenor,o])),Y=[];let N="";return n.forEach((o,e)=>{if(!b[o])return;const r=_(e),s=F(Number(b[o].yield));Y.push(`${r.toFixed(1)},${s.toFixed(1)}`),N+=`<circle cx="${r.toFixed(1)}" cy="${s.toFixed(1)}" r="3.6" fill="${u}"><title>${o}: ${Number(b[o].yield).toFixed(3)}%</title></circle>
               <text x="${r.toFixed(1)}" y="${(s-8).toFixed(1)}" text-anchor="middle" fill="${u}" font-size="9.5" font-weight="600">${Number(b[o].yield).toFixed(2)}</text>`}),Y.length?`<polyline fill="none" stroke="${u}" stroke-width="2" points="${Y.join(" ")}" />${N}`:""},E=n.map((a,u)=>`<text x="${_(u).toFixed(1)}" y="${p-8}" text-anchor="middle" fill="${g}" font-size="10.5">${a}</text>`).join("");f.innerHTML=`
    <svg viewBox="0 0 ${d} ${p}" role="img" aria-label="中美主权国债收益率曲线">
      <g transform="translate(${t.left}, 12)">
        <rect width="10" height="3" y="-4" fill="${w}" />
        <text x="14" y="0" fill="${g}" font-size="10.5">美国国债${T.length?"":" (暂缺)"}</text>
        <rect x="92" width="10" height="3" y="-4" fill="${z}" />
        <text x="106" y="0" fill="${g}" font-size="10.5">中国国债${k.length?"":" (暂缺)"}</text>
      </g>
      ${L}
      ${B(T,w)}
      ${B(k,z)}
      ${E}
    </svg>`}function Q(f,M,k="3M",T=!1){if(!f)return;const C={"1M":22,"3M":66,"6M":132,"1Y":260}[k]||66,n=(M||[]).slice(-C).filter(o=>H(o.us_10y_yield)||H(o.cn_10y_yield));if(n.length<2){f.innerHTML='<div class="chart-empty">暂无足够国债历史序列</div>';return}const d=580,p=235,t={top:24,right:20,bottom:30,left:52},l=d-t.left-t.right,c=p-t.top-t.bottom,$=n.map((o,e)=>t.left+e/(n.length-1)*l),m=n.map(o=>o.date),_=v("--grid")||"rgba(132,142,156,0.14)",F=v("--text-sec")||"#848E9C",y=v("--s-2")||"#5D9CEC",g=v("--s-3")||"#E05A6A",w=v("--s-1")||"#CFAF70";if(T){const o=n.map(x=>H(x.us_10y_yield)&&H(x.cn_10y_yield)?Math.round((Number(x.us_10y_yield)-Number(x.cn_10y_yield))*100):null),e=o.filter(H);if(e.length<2){f.innerHTML='<div class="chart-empty">缺少中债 10Y 真实连续序列，暂无法绘制中美利差</div>';return}const r=q(Math.min(...e),Math.max(...e),6),s=x=>t.top+c-(x-r.min)/Math.max(1,r.max-r.min)*c,G=r.ticks.map(x=>`<line x1="${t.left}" y1="${s(x).toFixed(1)}" x2="${d-t.right}" y2="${s(x).toFixed(1)}" stroke="${_}" />
                   <text x="${t.left-8}" y="${(s(x)+4).toFixed(1)}" text-anchor="end" fill="${F}" font-size="10">${x.toFixed(0)}bp</text>`).join(""),i=U(o.map((x,D)=>x==null?null:[$[D],s(x)]),m,w),h=W(m,5).map(({idx:x,text:D})=>`<text x="${$[x].toFixed(1)}" y="${p-8}" text-anchor="middle" fill="${F}" font-size="10">${D}</text>`).join("");f.innerHTML=`<svg class="simple-svg" viewBox="0 0 ${d} ${p}">
      <text x="${t.left}" y="12" fill="${w}" font-size="10.5" font-weight="600">US10Y − CN10Y 利差 (bp)</text>
      ${G}${i}
      <line class="crosshair-v" x1="0" y1="${t.top}" x2="0" y2="${t.top+c}" stroke="${F}" stroke-dasharray="3,3" opacity="0" />${h}</svg>`,S(f,$,x=>`<div class="tt-date">${n[x].date}</div><div class="tt-row"><span style="color:${w}">中美利差</span><span>${o[x]!=null?`${o[x]} bp`:"—"}</span></div><div class="tt-row"><span style="color:${y}">美债10Y</span><span>${V(n[x].us_10y_yield,3,"%")}</span></div><div class="tt-row"><span style="color:${g}">中债10Y</span><span>${V(n[x].cn_10y_yield,3,"%")}</span></div>`);return}const z=n.map(o=>H(o.us_10y_yield)?Number(o.us_10y_yield):null),L=n.map(o=>H(o.cn_10y_yield)?Number(o.cn_10y_yield):null),B=[...z,...L].filter(H),E=q(Math.min(...B),Math.max(...B),6),a=o=>t.top+c-(o-E.min)/Math.max(.1,E.max-E.min)*c,u=E.ticks.map(o=>`<line x1="${t.left}" y1="${a(o).toFixed(1)}" x2="${d-t.right}" y2="${a(o).toFixed(1)}" stroke="${_}" />
                 <text x="${t.left-8}" y="${(a(o)+4).toFixed(1)}" text-anchor="end" fill="${F}" font-size="10">${o.toFixed(2)}%</text>`).join(""),b=U(z.map((o,e)=>o==null?null:[$[e],a(o)]),m,y),Y=U(L.map((o,e)=>o==null?null:[$[e],a(o)]),m,g),N=W(m,5).map(({idx:o,text:e})=>`<text x="${$[o].toFixed(1)}" y="${p-8}" text-anchor="middle" fill="${F}" font-size="10">${e}</text>`).join("");f.innerHTML=`<svg class="simple-svg" viewBox="0 0 ${d} ${p}">
    <g transform="translate(${t.left}, 12)">
      <rect width="10" height="3" y="-4" fill="${y}" /><text x="14" y="0" fill="${F}" font-size="10.5">美债 10Y</text>
      <rect x="82" width="10" height="3" y="-4" fill="${g}" /><text x="96" y="0" fill="${F}" font-size="10.5">中债 10Y</text>
      <text x="${l}" y="0" text-anchor="end" fill="${F}" font-size="10">同 Y 轴 (%)</text>
    </g>
    ${u}
    ${b}
    ${Y}
    <line class="crosshair-v" x1="0" y1="${t.top}" x2="0" y2="${t.top+c}" stroke="${F}" stroke-dasharray="3,3" opacity="0" />${N}</svg>`,S(f,$,o=>{const e=n[o],r=H(e.us_10y_yield)&&H(e.cn_10y_yield)?`${Math.round((e.us_10y_yield-e.cn_10y_yield)*100)} bp`:"—";return`<div class="tt-date">${e.date}</div>
            <div class="tt-row"><span style="color:${y}">美债 10Y</span><span>${V(e.us_10y_yield,3,"%")}</span></div>
            <div class="tt-row"><span style="color:${g}">中债 10Y</span><span>${V(e.cn_10y_yield,3,"%")}</span></div>
            <div class="tt-row"><span>中美利差</span><span>${r}</span></div>`})}function O(f,M,k="3M"){if(!f)return;const T={"1M":22,"3M":66,"6M":132,"1Y":260}[k]||66,C=(M||[]).slice(-T),n=C.filter(s=>H(s.cn_etf_net_flow_yi));if(!n.length){f.innerHTML='<div class="chart-empty">所选区间暂无交易所官方份额净申赎数据（缺失日不补 0）。<br/><span class="muted">可切换更长区间，或查看数据源中的缺失原因。</span></div>';return}const d=880,p=240,t={top:24,right:56,bottom:30,left:54},l=d-t.left-t.right,c=p-t.top-t.bottom;let $=0;const m=C.map(s=>H(s.cn_etf_net_flow_yi)?Number(($+=Number(s.cn_etf_net_flow_yi)).toFixed(2)):null),_=Math.max(10,...n.map(s=>Math.abs(Number(s.cn_etf_net_flow_yi))))*1.15,F=m.filter(H),y=q(Math.min(0,...F),Math.max(0,...F),5),g=l/C.length,w=C.map((s,G)=>t.left+G*g+g/2),z=Math.min(20,Math.max(3,g*.58)),L=t.top+c/2,B=s=>L-s/_*(c/2),E=s=>t.top+c-(s-y.min)/Math.max(1,y.max-y.min)*c,a=v("--up")||"#E05A6A",u=v("--down")||"#24B38A",b=v("--s-1")||"#CFAF70",Y=v("--grid")||"rgba(132,142,156,0.14)",N=v("--text-sec")||"#848E9C",o=C.map((s,G)=>{if(!H(s.cn_etf_net_flow_yi))return"";const i=Number(s.cn_etf_net_flow_yi),h=i>=0?B(i):L,x=Math.max(2,Math.abs(B(i)-L));return`<rect x="${(w[G]-z/2).toFixed(1)}" y="${h.toFixed(1)}" width="${z.toFixed(1)}" height="${x.toFixed(1)}" rx="1.5" fill="${i>=0?a:u}" opacity="0.88" />`}).join(""),e=I(m.map((s,G)=>s!=null?[w[G],E(s)]:null)),r=W(C.map(s=>s.date),7).map(({idx:s,text:G})=>`<text x="${w[s].toFixed(1)}" y="${p-8}" text-anchor="middle" fill="${N}" font-size="10">${G}</text>`).join("");f.innerHTML=`<svg class="simple-svg" viewBox="0 0 ${d} ${p}">
    <g transform="translate(${t.left}, 12)">
      <rect width="10" height="8" y="-7" fill="${a}" rx="1" /><text x="14" y="0" fill="${N}" font-size="10.5">单日净流入(亿)</text>
      <rect x="115" width="10" height="8" y="-7" fill="${u}" rx="1" /><text x="129" y="0" fill="${N}" font-size="10.5">单日净流出(亿)</text>
      <rect x="232" width="12" height="3" y="-4" fill="${b}" /><text x="248" y="0" fill="${N}" font-size="10.5">有效日累计(右轴)</text>
    </g>
    <line x1="${t.left}" y1="${t.top}" x2="${d-t.right}" y2="${t.top}" stroke="${Y}" />
    <line x1="${t.left}" y1="${L}" x2="${d-t.right}" y2="${L}" stroke="${Y}" stroke-width="1.3" />
    <line x1="${t.left}" y1="${t.top+c}" x2="${d-t.right}" y2="${t.top+c}" stroke="${Y}" />
    <text x="${t.left-8}" y="${t.top+4}" text-anchor="end" fill="${N}" font-size="10">+${_.toFixed(0)}亿</text>
    <text x="${t.left-8}" y="${L+4}" text-anchor="end" fill="${N}" font-size="10">0</text>
    <text x="${t.left-8}" y="${t.top+c+4}" text-anchor="end" fill="${N}" font-size="10">-${_.toFixed(0)}亿</text>
    <text x="${d-t.right+8}" y="${t.top+4}" text-anchor="start" fill="${b}" font-size="10">${y.max.toFixed(0)}亿</text>
    <text x="${d-t.right+8}" y="${t.top+c+4}" text-anchor="start" fill="${b}" font-size="10">${y.min.toFixed(0)}亿</text>
    ${o}
    ${e?`<path d="${e}" fill="none" stroke="${b}" stroke-width="2" />`:""}
    <line class="crosshair-v" x1="0" y1="${t.top}" x2="0" y2="${t.top+c}" stroke="${N}" stroke-dasharray="3,3" opacity="0" />${r}</svg>`,S(f,w,s=>`<div class="tt-date">${C[s].date}</div><div class="tt-row"><span>单日净申赎</span><span>${C[s].cn_etf_net_flow_yi!=null?R(C[s].cn_etf_net_flow_yi,2," 亿"):"数据暂缺"}</span></div><div class="tt-row"><span style="color:${b}">区间累计</span><span>${m[s]!=null?R(m[s],2," 亿"):"—"}</span></div>`)}function tt(f,M){if(!f)return;const k=M?.history||[];if(k.length<2){f.innerHTML='<div class="chart-empty">暂无足够历史温度序列</div>';return}const T=860,C=230,n={top:24,right:56,bottom:28,left:46},d=T-n.left-n.right,p=C-n.top-n.bottom,t=k.map(e=>e[0]),l=k.map(e=>Number(e[1])),c=k.map(e=>Number(e[2])),$=k.map((e,r)=>n.left+r/(k.length-1)*d),m=e=>n.top+p-Math.max(0,Math.min(100,e))/100*p,_=q(Math.min(...c),Math.max(...c),5),F=e=>n.top+p-(e-_.min)/Math.max(1e-6,_.max-_.min)*p,y=v("--grid")||"rgba(132,142,156,0.14)",g=v("--text-sec")||"#848E9C",w=v("--s-1")||"#CFAF70",z=v("--s-2")||"#5D9CEC",L=`tg-${Math.random().toString(36).slice(2,7)}`,E=[0,20,40,65,80,100].map(e=>{const r=m(e),s=e===20||e===80?'stroke-dasharray="4,3"':"";return`<line x1="${n.left}" y1="${r.toFixed(1)}" x2="${T-n.right}" y2="${r.toFixed(1)}" stroke="${y}" ${s} />
              <text x="${n.left-8}" y="${(r+3.5).toFixed(1)}" text-anchor="end" fill="${g}" font-size="10">${e}</text>`}).join(""),a=c[c.length-1]<20?3:c[c.length-1]<1e3?2:0,u=_.ticks.map(e=>{const r=F(e);return r<n.top-2||r>n.top+p+2?"":`<text x="${T-n.right+8}" y="${(r+3.5).toFixed(1)}" text-anchor="start" fill="${z}" font-size="10">${e.toFixed(a)}</text>`}).join(""),b=I(l.map((e,r)=>[$[r],m(e)])),Y=`${b} L ${$[$.length-1].toFixed(1)} ${(n.top+p).toFixed(1)} L ${$[0].toFixed(1)} ${(n.top+p).toFixed(1)} Z`,N=I(c.map((e,r)=>[$[r],F(e)])),o=W(t,7).map(({idx:e,text:r})=>`<text x="${$[e].toFixed(1)}" y="${C-7}" text-anchor="middle" fill="${g}" font-size="10">${A(r)}</text>`).join("");f.innerHTML=`<svg class="simple-svg" viewBox="0 0 ${T} ${C}" role="img" aria-label="近1年5因子市场温度与标的走势对照">
    <defs>
      <linearGradient id="${L}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${w}" stop-opacity="0.22" />
        <stop offset="100%" stop-color="${w}" stop-opacity="0.01" />
      </linearGradient>
    </defs>
    <g transform="translate(${n.left}, 12)">
      <rect width="12" height="3" y="-4" fill="${w}" /><text x="16" y="0" fill="${g}" font-size="10.5">5因子温度分 (左轴 0–100)</text>
      <rect x="162" width="12" height="3" y="-4" fill="${z}" /><text x="178" y="0" fill="${g}" font-size="10.5">${A(M.id)} 收盘价 (右轴)</text>
    </g>
    ${E}
    ${u}
    <path d="${Y}" fill="url(#${L})" />
    <path d="${N}" fill="none" stroke="${z}" stroke-width="1.5" opacity="0.82" />
    <path d="${b}" fill="none" stroke="${w}" stroke-width="2.1" />
    <line class="crosshair-v" x1="0" y1="${n.top}" x2="0" y2="${n.top+p}" stroke="${g}" stroke-dasharray="3,3" opacity="0" />
    ${o}
  </svg>`,S(f,$,e=>{const r=l[e],s=r<20?"极低温度区":r<40?"偏低温度区":r<65?"中性温度区":r<80?"偏高温度区":"高温区";return`<div class="tt-date">${A(t[e])}</div>
            <div class="tt-row"><span style="color:${w}">5因子温度</span><span><strong>${r.toFixed(1)} 分</strong> (${s})</span></div>
            <div class="tt-row"><span style="color:${z}">${A(M.id)} 收盘</span><span>${V(c[e],a)}</span></div>`})}function et(f,M,k="1Y",T="norm"){if(!f)return;const C=M?.series_1y||[],n={"1M":22,"3M":66,"6M":132,"1Y":252}[k]||252,d=C.slice(-n);if(d.length<2){f.innerHTML='<div class="chart-empty">暂无足够股债历史对照序列</div>';return}const p=860,t=245,l={top:24,right:24,bottom:28,left:54},c=p-l.left-l.right,$=t-l.top-l.bottom,m=d.map(i=>i[0]),_=d.map((i,h)=>l.left+h/(d.length-1)*c),F=v("--grid")||"rgba(132,142,156,0.14)",y=v("--text-sec")||"#848E9C",g=v("--s-3")||"#E05A6A",w=v("--s-2")||"#5D9CEC",z=v("--s-1")||"#CFAF70";if(T==="ratio"){const i=d.map(P=>Number(P[3])),h=q(Math.min(...i),Math.max(...i),6),x=P=>l.top+$-(P-h.min)/Math.max(1e-6,h.max-h.min)*$,D=i[i.length-1]<1?4:2,X=h.ticks.map(P=>{const j=x(P);return j<l.top-2||j>l.top+$+2?"":`<line x1="${l.left}" y1="${j.toFixed(1)}" x2="${p-l.right}" y2="${j.toFixed(1)}" stroke="${F}" />
                <text x="${l.left-8}" y="${(j+4).toFixed(1)}" text-anchor="end" fill="${y}" font-size="10">${P.toFixed(D)}</text>`}).join(""),Z=I(i.map((P,j)=>[_[j],x(P)])),J=W(m,7).map(({idx:P,text:j})=>`<text x="${_[P].toFixed(1)}" y="${t-7}" text-anchor="middle" fill="${y}" font-size="10">${A(j)}</text>`).join("");f.innerHTML=`<svg class="simple-svg" viewBox="0 0 ${p} ${t}" role="img" aria-label="股债相对比值走势">
      <g transform="translate(${l.left}, 12)">
        <rect width="12" height="3" y="-4" fill="${z}" />
        <text x="16" y="0" fill="${y}" font-size="10.5">价格比值 ${A(M.formula)}（当前 3 年分位 ${V(M.percentile_3y,1,"%")}）</text>
      </g>
      ${X}
      <path d="${Z}" fill="none" stroke="${z}" stroke-width="2.1" />
      <line class="crosshair-v" x1="0" y1="${l.top}" x2="0" y2="${l.top+$}" stroke="${y}" stroke-dasharray="3,3" opacity="0" />
      ${J}
    </svg>`,S(f,_,P=>`<div class="tt-date">${A(m[P])}</div>
      <div class="tt-row"><span style="color:${z}">${A(M.formula)}</span><span><strong>${i[P].toFixed(D)}</strong></span></div>
      <div class="tt-row"><span>区间起点比值</span><span>${i[0].toFixed(D)} (${R((i[P]-i[0])/i[0]*100,2,"%")})</span></div>`);return}const L=Number(d[0][1])||100,B=Number(d[0][2])||100,E=d.map(i=>Number(i[1])/L*100),a=d.map(i=>Number(i[2])/B*100),u=[...E,...a],b=q(Math.min(...u),Math.max(...u),6),Y=i=>l.top+$-(i-b.min)/Math.max(.1,b.max-b.min)*$,N=b.ticks.map(i=>{const h=Y(i);return h<l.top-2||h>l.top+$+2?"":`<line x1="${l.left}" y1="${h.toFixed(1)}" x2="${p-l.right}" y2="${h.toFixed(1)}" stroke="${F}" />
              <text x="${l.left-8}" y="${(h+4).toFixed(1)}" text-anchor="end" fill="${y}" font-size="10">${i.toFixed(1)}</text>`}).join(""),o=Y(100),e=o>=l.top&&o<=l.top+$?`<line x1="${l.left}" y1="${o.toFixed(1)}" x2="${p-l.right}" y2="${o.toFixed(1)}" stroke="${y}" stroke-dasharray="3,3" opacity="0.45" />`:"",r=I(E.map((i,h)=>[_[h],Y(i)])),s=I(a.map((i,h)=>[_[h],Y(i)])),G=W(m,7).map(({idx:i,text:h})=>`<text x="${_[i].toFixed(1)}" y="${t-7}" text-anchor="middle" fill="${y}" font-size="10">${A(h)}</text>`).join("");f.innerHTML=`<svg class="simple-svg" viewBox="0 0 ${p} ${t}" role="img" aria-label="股债归一化收益对照">
    <g transform="translate(${l.left}, 12)">
      <rect width="12" height="3" y="-4" fill="${g}" /><text x="16" y="0" fill="${y}" font-size="10.5">权益 ${A(M.eq_id)}</text>
      <rect x="115" width="12" height="3" y="-4" fill="${w}" /><text x="131" y="0" fill="${y}" font-size="10.5">国债 ${A(M.bd_id)}</text>
      <text x="${c}" y="0" text-anchor="end" fill="${y}" font-size="10">视口首日=100</text>
    </g>
    ${N}
    ${e}
    <path d="${r}" fill="none" stroke="${g}" stroke-width="2" />
    <path d="${s}" fill="none" stroke="${w}" stroke-width="2" />
    <line class="crosshair-v" x1="0" y1="${l.top}" x2="0" y2="${l.top+$}" stroke="${y}" stroke-dasharray="3,3" opacity="0" />
    ${G}
  </svg>`,S(f,_,i=>{const h=E[i]-100,x=a[i]-100;return`<div class="tt-date">${A(m[i])}</div>
            <div class="tt-row"><span style="color:${g}">权益 ${A(M.eq_id)}</span><span>${E[i].toFixed(1)} (${R(h,2,"%")})</span></div>
            <div class="tt-row"><span style="color:${w}">国债 ${A(M.bd_id)}</span><span>${a[i].toFixed(1)} (${R(x,2,"%")})</span></div>
            <div class="tt-row"><span>相对差 (股−债)</span><span>${R(h-x,2,"%")}</span></div>`})}export{et as renderEquityBondChart,O as renderEtfFlowChart,tt as renderTemperatureHistoryChart,K as renderYieldCurveChart,Q as renderYieldHistoryChart};
