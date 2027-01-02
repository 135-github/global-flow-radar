import test from "node:test";
import assert from "node:assert/strict";
import {emptyBook} from "../docs/js/fundBook.js";
import {draftReader,mergeDrafts,readHoldings,splitList} from "../docs/js/fundImport.js";
import {paths} from "../docs/js/fundPaths.js";
import {publicTerms,withTerms,illustration} from "../docs/js/fundTerms.js";
import {classGroup,lookThrough,overlap,depositOptions} from "../docs/js/compound.js";

const catalog=withTerms(Object.values(paths));
const draft=draftReader(catalog);
const parse=s=>readHoldings(splitList(s));
const chosen=rows=>rows.map((row,index)=>({index,draft:draft(row)}));

test("bare codes become separate candidates, never prices or transaction evidence",()=>{
  const codes=["000051","007339","009051","021550"];
  for(const raw of [codes.join(" "),codes.join(","),"000051，007339、009051 021550",codes.join("\n")]){
    const {rows,ambiguous}=parse(raw);
    assert.equal(ambiguous,false);
    const {next,total}=mergeDrafts(emptyBook(),chosen(rows),catalog);
    assert.deepEqual(next.rows.map(r=>r.code),codes);
    assert.ok(next.rows.every(r=>r.status==="unknown"&&!r.amount));
    assert.equal(total,0);
  }
  assert.throws(()=>parse("000051,120000"),/分行/);
  assert.equal(parse("000051、007339").rows.length,2);
  assert.equal(parse("基金代码,持有金额\n000051,120000").rows[0].amount,"120000");
  assert.equal(parse("000051,12.00").ambiguous,true);
  assert.throws(()=>parse(Array(201).fill("021551").join(",")),/200/);
});

test("low volatility 100 is separate from CSI dividend and never guesses a share",()=>{
  for(const code of ["021550","021551"]){
    assert.equal(classGroup(code),"lowvol");
    assert.equal(catalog.filter(f=>f.code===code).length,1);
    assert.equal(draft({code}).group,"lowvol");
    assert.equal(draft({name:paths[code].name}).code,code);
    assert.equal(publicTerms({code,group:"dividend"}),null);
  }
  assert.equal(draft({name:"博时中证红利低波100联接A"}).code,"021550");
  assert.equal(draft({name:"博时中证红利低波动100ETF联…"}).code,"");
  assert.equal(classGroup("009051"),"dividend");
  assert.throws(()=>mergeDrafts(emptyBook(),chosen([{name:paths["021550"].name,code:"009051"}]),catalog),/份额/);
  const a=publicTerms(paths["021550"]),c=publicTerms(paths["021551"]);
  if(a.checked==="2027-01-01"){
    assert.equal(a.standard,.3);
    assert.equal(a.cap,500);
    assert.match(a.schedule,/bosera\.com\/fund\/021550/);
    assert.equal(c.service,.2);
    assert.equal(c.firstYear,true);
    assert.equal(illustration(paths["021551"],10000,36).cost,80);
  }
});

test("low volatility A and C trace the same ETF, reject mixed evidence",()=>{
  const day="2027-01-02";
  const report={day:"2026-09-30",checked:day,etf:"159307",kind:"cn",portion:94.53,
    direct:[],top:Array.from({length:10},(_,i)=>({code:String(600000+i),weight:2,name:"示例"}))};
  const data={day,paths:{"021550":report},errors:[]};
  const get=code=>lookThrough(data,code,day);
  assert.ok(overlap(get("021550"),get("021551")).same);
  assert.ok(Math.abs(get("021550").cover-18.906)<1e-8);
  report.etf="515180";
  assert.equal(get("021551"),null);
  const low={day,start:"2020-02-04",end:day,source:"ETF.run",method:"equal",samples:400,
    pe:10,pb:1,peRank:12,pbRank:14,peMedian:11,pbMedian:1.1,code:"930955"};
  const factor=row=>depositOptions([], [{group:"lowvol",pct:100}],10000,
    {day,markets:{hl100:row,zzhl:low}},day).lines[0].factor;
  assert.equal(factor(low),11);
  assert.equal(factor({...low,code:"000922"}),10);
  assert.equal(factor(undefined),10);
});
