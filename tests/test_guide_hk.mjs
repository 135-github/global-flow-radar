import test from "node:test";
import assert from "node:assert/strict";
import {contribution,riskSleeves,sleeves,strategies} from "../docs/js/fundGuide.js";
import {checkPlan,recordCheck} from "../docs/js/fundCheck.js";
import {stressPlan} from "../docs/js/journey.js";

const day="2026-04-10";
const rows=["short","large","sp","nas","gold"].map((group,i)=>({
  group,code:String(900001+i),amount:0,guidePick:true,status:"open",checked:day
}));
const hk={group:"hktech",amount:5000,code:"900009",status:"open",checked:day};
const balanced={choice:1,budget:100};

test("Existing Hong Kong assets do not distort five-way weights, drift or caps",()=>{
  const base=rows.map((r,i)=>({...r,amount:i*731}));
  base[0]={...base[0],status:"capped",limit:321};
  const book={rows:[...base,hk,{group:"hsi",amount:113}]};
  const original=structuredClone(book);
  for(const choice of strategies.keys()){
    for(const paid of [[0,0,0,0,0],[25,30,31,0,1]]){
      const preset={choice,budget:89};
      const a=checkPlan({rows:base},preset,day,paid);
      const b=checkPlan(book,preset,day,paid);
      assert.deepEqual(b.lines,a.lines);
      assert.equal(b.total-a.total,b.retained);
      assert.equal(b.retained,5113);
      assert.equal(b.outside,0);
      assert.equal(b.spent+b.placed+b.held,8900);
      assert.ok(b.placed>0);
      assert.equal(b.lines[0].today,321-paid[0]);
    }
  }
  assert.deepEqual(original,book);
});

test("HK-only portfolios keep the entire position and include it in scenario losses",()=>{
  const plan=checkPlan({rows:[hk]},balanced,day);
  assert.equal(plan.held,10000);
  assert.equal(plan.current,-30);
  assert.ok(Math.abs(plan.decline+20.9)<1e-8);
  assert.deepEqual(plan.lines.map(l=>l.add),strategies[1].weights);
  assert.deepEqual(stressPlan(plan,[0,0,0,0,0,-50]),{now:-2500,after:-2500,total:15000});
  assert.deepEqual(stressPlan(plan,[0,0,0,0,0]),{now:-1500,after:-1500,total:15000});
  assert.equal(stressPlan(plan,[0,0,0,0,0,101]),null);
  assert.equal(riskSleeves([hk]).length,6);
  assert.equal(riskSleeves([{...hk,amount:0}]),sleeves);
  const full=checkPlan({rows:[...rows,hk]},balanced,day);
  assert.equal(full.placed,10000);
  assert.ok(full.lines.every(l=>!l.drift));
  assert.deepEqual(stressPlan(full,[-100,-100,-100,-100,-100,-100]),
    {now:-5000,after:-15000,total:15000});
});

test("Unmapped assets still pause the generic plan, without counting HK twice",()=>{
  for(const group of ["other","overseas","cash"]){
    const p=contribution([...rows,hk,{group,amount:1200}],1,100,day);
    assert.equal(p.retained,5000);
    assert.equal(p.outside,1200);
    assert.equal(p.current,null);
    assert.equal(p.held,10000);
    assert.ok(p.lines.every(l=>!l.target));
    assert.equal(stressPlan(p,[0,0,0,0,0,0]),null);
  }
  assert.throws(()=>recordCheck({rows:[hk]},balanced,hk,{day,pick:true,status:"open"},day),/五类/);
  assert.equal(checkPlan({rows:[...rows,hk]},balanced,"2026-04-11").placed,0);
});
