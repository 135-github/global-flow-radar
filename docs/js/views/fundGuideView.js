import {escHtml as h} from "../format.js";
import {availability,states} from "../fundBook.js";
import {ring} from "./fundVisuals.js";
import {contribution,hkRisk,sleeve,strategies} from "../fundGuide.js";

const currency=new Intl.NumberFormat("zh-CN",{maximumFractionDigits:2});
const yuan=n=>currency.format(n/100);
let pending;
export const guideDefaults=book=>pending?.book===book?pending.guide:book.guide||{choice:1,budget:100};
const planLink='<a href="#/tab/funds?section=fund-plan">选择基金与核对限额 →</a>';
function studyLink(label){
  return document.getElementById("local-fund-reading")&&location.protocol==="file:"?
    `<button class="ctrl-btn" data-fund="handbook:study">${label} →</button>`:
    `<a href="四组指数与定投方案.html" target="_blank" rel="noreferrer noopener">${label} ↗</a>`;
}
export function reviewMatch(row,review) {
  return review?.items?.find(x=>x.group===row.group&&x.name===row.name&&(!x.code||x.code===row.code));
}

export function guideView(book,review,full=false) {
  const {choice,budget}=guideDefaults(book);
  const logged=book.rows.some(r=>r.amount);
  return `<section class="fd-card fg-card">
    <div class="fd-section-title"><h2>${logged?"新增资金分配":"资产配置试算"}</h2><small>${logged?"按本机持仓试算":"示例组合"}</small></div>
    <form data-guide>
      <div class="fg-switch" role="group" aria-label="选择风险示例">
        ${strategies.map((p,i)=>`<button type="button" data-choice="${i}" aria-pressed="${i===choice}">${p.title}</button>`).join("")}
      </div>
      <div class="fg-input"><label>新增预算（元）<input name="incoming" type="number" min="1" max="100000000" step="1" required value="${budget}"></label>
        <div class="fx-amounts">${[100,500,1000].map(n=>`<button type="button" data-amount="${n}" aria-label="预算 ${n} 元">${n}</button>`).join("")}</div></div>
      ${logged?"<small>请先扣除已安排的扣款和在途资金。</small>":""}
      <div data-show-guide aria-live="polite"></div>
      <div class="fd-actions"><button class="ctrl-btn">保存此方案</button>${full?"":planLink}<span role="status"></span></div>
      <small>只填能长期投入的金额，近期用款请先留出。方案仅保存在本机。此处与手动预算、自定目标分别计算，避免重复投入。</small>
    </form>
    ${review&&logged&&book.rows.some(r=>reviewMatch(r,review))?`<div class="fg-tip">${h(review.reminder)} ${studyLink("完整研究与曲线")}</div>`:""}
  </section>`;
}

function entries(line,book,review) {
  if(!line.funds.length)return '<small>清单中暂无此类基金</small>';
  const options=line.funds.map(row=>{
    const i=book.rows.indexOf(row);
    return `<option value="${i}" ${row.guidePick?"selected":""}>${row.focus?"★ ":""}${h(row.name)}${availability(row)==="unknown"?"":" · "+states[availability(row)]}</option>`;
  });
  const ref=line.funds.find(r=>reviewMatch(r,review)?.preferred);
  return `<select aria-label="${line.label}补差入口" data-guide-route="${line.key}"><option value="">只看试算，未选基金</option>${options.join("")}</select>
    ${ref?`<small>本机研究重点 · ${h(ref.name)}</small>`:""}`;
}

function display(plan,profile,book,full,review) {
  const {lines,total,base,retained,outside,decline,current}=plan;
  const pct=v=>v.toFixed(1)+"%";
  const blocked=outside>0;
  const example=!total||blocked;
  return `<p>${profile.note}</p>
    ${retained?`<small>港股 ${yuan(retained)} 元，占总资产 ${pct(retained*100/total)}，保留原额。下表比例只看其余五类。如需给港股分配新增资金，请用「按我的方向补差」。</small>`:""}
    ${blocked?`<p class="fd-warn">另有 ${yuan(outside)} 元在现金、其他美股或待分类中。请先核对分类，现仅显示目标示例，暂停按持仓补差。</p>`:""}
    <div class="fx-guide-grid">
      ${ring(lines.map(l=>({key:l.key,pct:l.weight})),"目标权益",lines.filter(l=>["sp","nas","cn"].includes(l.key)).reduce((v,l)=>v+l.weight,0)+"%")}
      <div class="fx-lines">
    <div class="fg-line fg-head"><span>方向</span><span>当前</span><span>目标</span><span>${blocked?"待分类":example?"示例金额":"本次补差"}</span></div>
    ${lines.map(l=>`<button type="button" class="fg-line" aria-pressed="false" data-allocation><span><i class="fg-${l.key}"></i>${l.label}</span><span>${base?pct(l.value*100/base):"—"}</span><span>${l.weight}%</span><strong>${blocked?"—":l.add+" 元"}</strong></button>
      `).join("")}</div></div>
    ${full&&!blocked?lines.filter(l=>l.funds.length).map(l=>`<div class="fg-route"><div><small>${l.label} · 补差入口</small>${entries(l,book,review)}</div>
      <small>${!l.add?"本次无需增加":!l.row?"未指定，暂留":l.today?`当日可安排 ${yuan(l.today)} 元${l.days>1?" · 超额部分暂留":""}`:(l.row.minimum&&["open","capped"].includes(l.status)?"未达起购额":l.status==="unknown"?"下单前填写额度":states[l.status])+" · 暂留"}</small></div>`).join(""):""}
    ${full&&!blocked&&!book.rows.length?`<div class="fd-result">这是示例分配。${plan.held?`<a href="#/tab/funds?section=fund-list">先选基金</a>，再核对当天可用额度。`:""}</div>`:
      full&&!blocked?`<div class="fd-result">按今日已核对额度，暂留 <b>${yuan(plan.held)} 元</b>。仅按今天一次计算，最低申购金额、实际费用和后续可用额度请在提交前确认。</div>`:""}
    <div class="fg-stress"><span>同步下跌情景${retained&&!blocked?"（含港股）":""}</span><span>${current==null?"":"当前 "+current.toFixed(2)+"%　"}${blocked?"示例":"目标"} <b>${decline.toFixed(2)}%</b></span></div>
    <details class="fx-method"><summary>计算方法和下跌假设</summary><small class="fg-method">按五类持仓与新增资金之和算目标，只给低于目标的方向补差，按缺口比例分配到整元。境内权益含国内宽基、红利及行业基金，债券含全部期限。假设债券、境内权益、标普、纳指与黄金分别下跌 3%、30%、30%、40%、10%${retained&&!blocked?`，港股下跌 ${-hkRisk.shock}%`:""}，均按人民币计。示例不代表预测或最大亏损。</small></details>`;
}

export function bindGuide(host,getBook,save,review) {
  const form=host.querySelector("[data-guide]");
  if(!form)return;
  const full=host.id==="fund-plan",note=form.querySelector("[role=status]"),output=form.querySelector("[data-show-guide]");
  const buttons=[...form.querySelectorAll("button[data-choice]")];
  let {choice}=guideDefaults(getBook());
  const routes=new Map();
  const draft=()=>{
    const book=getBook();
    const rows=book.rows.map((r,i)=>routes.has(sleeve(r))?{...r,guidePick:routes.get(sleeve(r))===String(i)}:r);
    return {...book,rows,guide:{choice,budget:form.elements.incoming.valueAsNumber}};
  };
  const refresh=()=>{
    const next=draft();
    const plan=contribution(next.rows,choice,next.guide.budget);
    if(form.checkValidity())pending={book:getBook(),guide:next.guide};
    note.textContent="";
    for(const preset of form.querySelectorAll("[data-amount]"))preset.setAttribute("aria-pressed",String(Number(preset.dataset.amount)===next.guide.budget));
    output.innerHTML=plan?display(plan,strategies[choice],next,full,review):"请输入 1 至 1 亿之间的整数。";
  };
  form.syncGuide=()=>{
    const next=guideDefaults(getBook());
    if(choice===next.choice&&form.elements.incoming.valueAsNumber===next.budget)return;
    choice=next.choice;
    form.elements.incoming.value=String(next.budget);
    buttons.forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.choice)===choice)));
    refresh();
  };
  for(const preset of form.querySelectorAll("[data-amount]"))preset.onclick=()=>{
    form.elements.incoming.value=preset.dataset.amount;
    refresh();
  };
  for(const button of buttons)button.onclick=()=>{
    choice=Number(button.dataset.choice);
    buttons.forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
    refresh();
  };
  form.oninput=e=>{
    const key=e?.target?.dataset.guideRoute;
    if(key)routes.set(key,e.target.value);
    refresh();
    if(key)form.querySelector(`[data-guide-route="${key}"]`)?.focus({preventScroll:true});
  };
  form.onsubmit=e=>{
    e.preventDefault();
    try{save(draft());note.textContent="方案已保存，未发起交易";}
    catch(err){note.textContent=err.message;}
  };
  refresh();
}

export function reviewNotes(book,review) {
  if(!review||!book.rows.some(r=>reviewMatch(r,review)))return "";
  return `<section class="fd-card fg-review">
    <div class="fd-section-title"><h2>四组指数怎么取舍</h2><small>仅本机 · ${h(review.asOf)}</small></div>
    <p>${h(review.summary)}</p>
    ${review.groups.map(g=>`<details><summary>${h(g.title)} <small>${h(g.pick)}</small></summary>
      <p>${h(g.note)}</p>
      ${g.funds.map(f=>`<div class="fg-item"><strong>${h(f.name)} · ${h(f.code)}</strong><small>${h(f.status)}　${h(f.fees)}</small><div>${h(f.performance)}</div></div>`).join("")}</details>`).join("")}
    <small>${h(review.method)}</small>
    ${studyLink("查看历史回撤、长期曲线和逐笔建议")}
  </section>`;
}
