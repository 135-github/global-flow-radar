import {groups, readBook} from "./fundBook.js";

const clean=s=>String(s??"").normalize("NFKC").trim();
const identity=s=>clean(s).toUpperCase().replace(/纳斯达克/g,"纳指").replace(/人民币|[\s·()－\-–]/g,"");
const headers={
  code:["基金代码","产品代码","代码","code"],
  name:["基金名称","基金简称","产品名称","名称","基金","name"],
  amount:["持有金额","持有市值","持仓市值","持仓金额","当前市值","市值","金额","amount"],
  gain:["持有收益","持仓收益","持有盈亏","浮动盈亏","gain"],
  yesterday:["昨日收益","昨日盈亏","yesterday"],
  group:["投资方向","分类","方向","group"]
};
function column(value){
  const label=clean(value).toLowerCase().replace(/\s|\(元\)|\/元/g,"");
  return Object.keys(headers).find(k=>headers[k].includes(label));
}

export function decodeList(bytes){
  if(bytes[0]===0xff&&bytes[1]===0xfe)return new TextDecoder("utf-16le").decode(bytes);
  if(bytes[0]===0xfe&&bytes[1]===0xff)return new TextDecoder("utf-16be").decode(bytes);
  try{return new TextDecoder("utf-8",{fatal:true}).decode(bytes);}
  catch{return new TextDecoder("gb18030",{fatal:true}).decode(bytes);}
}

// Excel and clipboard exports can contain quoted commas, escaped quotes and line breaks.
export function splitList(text){
  if(text.length>512000||text.includes("\0"))throw Error("请使用小于 500 KB 的文本清单。");
  const s=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").trim();
  const header=s.split("\n",1)[0];
  const sep=["\t",";","；",",","，","|"].find(c=>header.includes(c));
  if(!sep)return s.split("\n").map(line=>line.trim().split(/\s+/));
  const rows=[];
  let row=[],field="",inQuote=false;
  for(let i=0;i<=s.length;i++){
    const ch=s[i]??"\n";
    if(ch==='"'){
      if(inQuote&&s[i+1]==='"'){field+='"';i++;}
      else if(!field.trim()||inQuote)inQuote=!inQuote;
      else field+=ch;
    }else if(!inQuote&&(ch===sep||ch==="\n")){
      row.push(field.trim());field="";
      if(row.length>80||rows.length>500)throw Error("表格过大，请仅保留需要的持仓列。");
      if(ch==="\n"){rows.push(row);row=[];}
    }else field+=ch;
  }
  if(inQuote)throw Error("有一处引号未闭合，请检查表格。");
  return rows;
}

export function tableDrafts(rows){
  const lines=rows.filter(row=>row.some(v=>clean(v)!==""));
  if(!lines.length)throw Error("没有找到持仓。");
  const columns=Array.from(lines[0],column);
  const named=columns.includes("name")||columns.includes("code");
  if(named){
    const known=columns.filter(Boolean);
    if(new Set(known).size!==known.length)throw Error("有重复的列标题，请每项只保留一列。");
    if(!columns.includes("amount")&&lines[0].some(v=>/金额|市值|余额/.test(v)))
      throw Error("请把当前持有的金额列改名为「持有金额（元）」。");
    lines.shift();
  }
  if(!lines.length||lines.length>200)throw Error("请一次导入 1 到 200 条基金。");
  return lines.map((row,i)=>{
    const cells=Array.from(row,clean);
    if(named&&cells.slice(columns.length).some(Boolean))throw Error("第 "+(i+1)+" 行多出数据列，请给含千位逗号的金额加双引号或去掉千位逗号。");
    let keys=columns;
    if(!named){
      const code=/^\d{6}$/.test(cells[0]);
      const first=code?cells[1]:cells[0];
      const noName=code&&(!first||/^[\d¥.,]+元?$/.test(first));
      keys=[...(code?["code"]:[]),...(noName?[]:["name"]),"amount","gain","yesterday"];
      if(cells.length>keys.length||(!code&&!/[\u3400-\u9fffA-Za-z]/.test(first)))
        throw Error("第 "+(i+1)+" 行无法区分各列，请加上列标题。");
    }
    const d={};
    keys.forEach((k,j)=>{if(k)d[k]=cells[j]||"";});
    if(named&&/^\d{1,5}$/.test(d.code))d.code=d.code.padStart(6,"0");
    if(!d.name&&!d.code)throw Error("第 "+(i+1)+" 条缺少基金名称或代码。");
    return d;
  });
}

const directions=[
  [/沪深300/,"large"],[/中证A500/,"broad"],[/纳斯达克|纳指/,"nas"],[/标普500/,"sp"],
  [/恒生科技/,"hktech"],[/创业板/,"gem"],[/黄金/,"gold"],[/红利低波/,"lowvol"],[/中证红利/,"dividend"],
  [/价值100/,"value"],[/成长100/,"growth"],[/中证医疗/,"medical"],[/纯债/,"pure"],
  [/1[至~到]?3年(?:政金|政策性金融)/,"short"],[/13年.{0,2}国开/,"bank"],[/35年.{0,2}国开/,"medium"],
  [/710年.{0,2}国开/,"long"],[/债券|国债/,"bonds"],[/货币/,"cash"]
];
export function prepareDraft(input,catalog){
  const row={};
  for(const k of Object.keys(headers))row[k]=clean(input[k]);
  const byName=row.name&&catalog.filter(f=>identity(f.name)===identity(row.name));
  if(!row.code&&byName?.length===1&&!/[.…]{2}/.test(row.name))row.code=byName[0].code;
  const found=row.code&&catalog.find(f=>f.code===row.code);
  if(!row.name&&found)row.name=found.name;
  row.group=Object.keys(groups).find(k=>k===row.group||groups[k][0]===row.group)||
    found?.group||directions.find(([re])=>re.test(identity(row.name)))?.[1]||"other";
  return row;
}

function cents(value,signed=false){
  const s=clean(value).replace(/^([+-]?)\s*¥\s*/,"$1").replace(/元$/,"").replace(/^−/,"-").trim();
  if(!s||s==="--"||s==="—")return null;
  if(!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s))
    throw Error("金额请按元填写，最多两位小数，不能填百分比。");
  const n=Math.round(Number(s.replaceAll(",",""))*100);
  if(Math.abs(n)>1e12||(!signed&&n<0))throw Error("请检查持有金额和收益范围。");
  return n;
}

// Compare every checked entry before changing the book. A repeated six-digit code
// must resolve to one entry. Clipped names alone cannot identify a share class.
export function inspectDrafts(book,selected,catalog,{image=false}={}){
  const issues=[],entries=[],byCode=new Map(),byName=new Map();
  const directory=new Map(catalog.map(f=>[f.code,f]));
  const names=new Map(catalog.map(f=>[identity(f.name),f]));
  const held=new Map(book.rows.flatMap((r,i)=>r.code?[[r.code,i]]:[]));
  const savedNames=new Map();
  function groupBy(map,key,item){
    if(!map.has(key))map.set(key,[]);
    map.get(key).push(item);
  }
  for(const row of book.rows)groupBy(savedNames,identity(row.name),row);
  const report=(items,message,kind="invalid",field="share")=>issues.push({indices:items.map(x=>x.index),message,kind,field});
  for(const item of selected){
    const {draft,index,separate}=item;
    const name=clean(draft.name),code=clean(draft.code),group=draft.group;
    const key=identity(name).replace(/\.{2,}$/,"…");
    if(/^\d{6}$/.test(code))groupBy(byCode,code,item);
    let field="name";
    if(key)groupBy(byName,key,item);
    try{
      if(!name||name.length>80)throw Error("请补充基金名称，最多 80 字。");
      field="code";
      if(code&&!/^\d{6}$/.test(code))throw Error("代码应为六位数字，未确认请留空。");
      if(!Object.hasOwn(groups,group))throw Error("请核对投资方向。");
      field="share";
      let oldIndex=held.get(code);
      if(item.matchIndex!==undefined){
        const target=book.rows[item.matchIndex];
        if(!Number.isInteger(item.matchIndex)||!target||target.code!==code||target.group!==group||
           clean(target.name)!==name)throw Error("原记录已变化，请重新选择要更新的持仓。");
        oldIndex=item.matchIndex;
      }
      const old=book.rows[oldIndex];
      const known=directory.get(code),registered=names.get(identity(name));
      if(code&&registered&&registered.code!==code&&!old)throw Error("名称对应 "+registered.code+"，请核对份额。");
      if(known&&(known.group!==group||identity(known.name)!==identity(name))&&
        !(old&&old.name===name&&old.group===group))throw Error("代码对应"+known.name+"，请核对名称、方向与份额。");
      if(old&&(identity(old.name)!==identity(name)||old.group!==group))throw Error("同代码原记录为"+old.name+"，请先核对。");
      if(!old&&savedNames.get(identity(name))?.some(r=>!code||!r.code))
        throw Error("清单中已有同名记录。请选定对应的原持仓，或跳过本条。");
      field="amount";
      const amount=cents(draft.amount);
      if(image&&amount==null)throw Error("截图金额未读清，请补填或跳过。");
      if(old&&amount==null)throw Error("更新已有记录需要填写持有金额。");
      field="gain";
      const gain=cents(draft.gain,true);
      field="yesterday";
      const yesterday=cents(draft.yesterday,true);
      const changed=old&&amount!==old.amount;
      const next={weight:0,status:"unknown",...old,code,name:old?.name??name,group,amount:amount??0,
        gain:gain??(changed?null:old?.gain??null),yesterday:yesterday??(changed?null:old?.yesterday??null),
        partial:!code&&(!!old?.partial||!!separate||/…|\.{2,}/.test(name))};
      entries.push({index,next,oldIndex});
    }catch(error){report([item],error.message,"invalid",field);}
  }
  for(const [code,items] of byCode){
    if(items.length>1)report(items,"代码 "+code+" 重复。请保留一条，或核对各自的份额。","code");
  }
  for(const items of byName.values()){
    if(items.length<2||items.every(item=>clean(item.draft.code)))continue;
    if(items.every(item=>Number.isInteger(item.matchIndex))&&new Set(items.map(item=>item.matchIndex)).size===items.length)continue;
    if(items.every(item=>item.matchIndex===undefined&&item.separate&&!clean(item.draft.code)))continue;
    const allBlank=items.every(item=>!clean(item.draft.code));
    report(items,allBlank?"同名且缺少代码，可能是不同份额。":"名称相同，有记录缺少代码。请核对份额。",
      allBlank?"unnamed":"mixed");
  }
  // Show the full conflict before any single-row errors in that group.
  issues.sort((a,b)=>Number(a.kind==="invalid")-Number(b.kind==="invalid"));
  const blocked=new Set(issues.flatMap(issue=>issue.indices));
  return {issues,blocked,entries};
}

// Only commit a completely reviewed selection. Skipping rows is an explicit user action.
export function mergeDrafts(book,selected,catalog,options){
  return applyReview(book,inspectDrafts(book,selected,catalog,options));
}

export function applyReview(book,{issues,entries}){
  if(issues.length){
    const first=issues[0];
    throw Error("第 "+first.indices.map(i=>i+1).join("、")+" 条 · "+first.message);
  }
  if(!entries.length)throw Error("请选择至少一条记录。");
  const rows=book.rows.slice();
  let added=0,updated=0,total=0;
  for(const {next,oldIndex} of entries){
    total+=next.amount;
    if(oldIndex!==undefined){rows[oldIndex]=next;updated++;}
    else{rows.push(next);added++;}
  }
  const unchanged=!added&&entries.every(({next,oldIndex})=>
    ["amount","gain","yesterday"].every(k=>next[k]===book.rows[oldIndex][k]));
  return {next:readBook(JSON.stringify({...book,rows,snapshot:unchanged?book.snapshot:null})),added,updated,total};
}

// A total on a list screenshot describes that list, never the entire saved book.
export function reconcileBalance(value,total){
  if(!clean(value))return null;
  const expected=cents(value);
  if(expected==null)throw Error("请填入清单总额，或留空跳过对账。");
  return {expected,difference:total-expected};
}

export function pictureTotal({words,width,headerWords}){
  if(headerWords){
    const balance=pictureTotal({words:headerWords,width:1080});
    if(balance)return balance;
  }
  const lines=[];
  for(const {text,rect:r} of words){
    const y=(r.top+r.bottom)/2;
    if(y>width*.95||Math.abs((r.left+r.right)/2-width/2)>width*.26)continue;
    let line=lines.find(l=>Math.abs(l.y-y)<width*.022);
    if(!line){line={y,cells:[]};lines.push(line);}
    line.cells.push({left:r.left,text});
  }
  const value=l=>l.cells.sort((a,b)=>a.left-b.left).map(c=>clean(c.text)).join("").replace(/\s/g,"");
  lines.sort((a,b)=>a.y-b.y);
  const header=lines.findIndex(l=>/^(?:总金额|总资产)(?:\(元\))?[人@◎]*$/.test(value(l)));
  const next=lines[header+1];
  if(header<0||!next||next.y-lines[header].y>width*.2)return "";
  const s=value(next);
  return pictureAmount(/^\d{1,3}(?:\.\d{3})+\.\d{2}$/.test(s)?s.slice(0,-3).replaceAll(".",",")+s.slice(-3):s);
}

// Screenshots use yuan; never infer a decimal point or a share class from a clipped name.
function pictureAmount(s,signed=false){
  const text=clean(s).replace(/[¥元\s]/g,"").replace(/^−/,"-");
  if(!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)\.\d{2}$/.test(text)||(!signed&&/^[+-]/.test(text)))return "";
  return text.replaceAll(",","");
}
const fundLike=s=>/联接|联[接按]|ETF|指数|债券|纳斯|标普|政[策金]|国开|黄金|混合|货币|沪深|中证|QDII|创业板|红利|成长|纯债|易方达|华夏|广发|摩根|博时/i.test(s);

export function pictureDrafts({words,width},withPosition=false){
  const lines=[];
  for(const {text,rect:r} of words){
    if(!clean(text))continue;
    const y=(r.top+r.bottom)/2/width,x=(r.left+r.right)/2/width;
    let line=lines.find(l=>Math.abs(l.y-y)<.022);
    if(!line){line={y,items:[]};lines.push(line);}
    line.items.push({x,left:r.left,text:clean(text)});
  }
  lines.sort((a,b)=>a.y-b.y);
  for(const l of lines){
    l.items.sort((a,b)=>a.left-b.left);
    l.col=(a=0,b=1)=>l.items.filter(i=>i.x>=a&&i.x<b).map(i=>i.text).join("").replace(/\s+/g,"");
    l.text=l.col();
    l.name=l.col(0,.415);
    l.mid=l.col(.415,.725);
    l.last=l.col(.725);
  }
  // An asset detail page has a separate six-digit code above the centered balance.
  for(const [i,line] of lines.entries()){
    const code=line.text.match(/^(\d{6})(?!\d)/)?.[1];
    if(!code||!i)continue;
    const name=lines[i-1].text;
    const label=lines.findIndex((l,j)=>j>i&&j<=i+5&&/^(?:持有)?金额/.test(l.text));
    if(label<0||!fundLike(name))continue;
    const gain=lines.findIndex((l,j)=>j>label&&j<=label+5&&l.text.includes("持有收益"));
    const amount=pictureAmount(lines[label+1]?.text);
    return [{name,code,amount,gain:gain>0?pictureAmount(lines[gain+1]?.mid,true):""}];
  }
  const result=[];
  for(let i=0;i<lines.length;i++){
    const l=lines[i],next=lines[i+1];
    if(!l.name||/收益|金额|总资产|资产详情|定投|更新|名称|分布/.test(l.name))continue;
    if(!/^[¥\d,.]+元?$/.test(l.mid)||!l.mid.includes("."))continue;
    let name=l.name,yesterday="";
    if(next&&next.y-l.y<.084&&(!next.mid||next.mid==="0.00"&&!/^[+−-]/.test(next.last)||/^[+−-]/.test(next.mid)||next.last.includes("%"))){
      if(!/定投|收益|更新|金选/.test(next.name))name+=next.name;
      yesterday=pictureAmount(next.mid,true);
      i++;
    }
    const code=name.match(/^\d{6}(?!\d)/)?.[0]||"";
    name=name.slice(code.length).replace(/[.,。]+$/,"…")
      .replace(/指[玫数]\(QDI[IN]*D([AC])$/i,"指数(QDII)$1");
    if(!code&&!fundLike(name))continue;
    result.push({name,code,amount:pictureAmount(l.mid),gain:pictureAmount(l.last,true),yesterday,...(withPosition?{y:l.y}:{})});
  }
  return result;
}
