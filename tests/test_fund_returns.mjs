import test from "node:test";
import assert from "node:assert/strict";
import {normalizeBook, today} from "../docs/js/fundBook.js";
import {progress} from "../docs/js/fundResearch.js";
import {ledger} from "../docs/js/compound.js";
import {progressPanel} from "../docs/js/views/fundResearchView.js";
import {fundStore} from "../docs/js/storage/fundStore.js";

import {nearestPoint} from "../docs/js/views/fundPlot.js";

test("chart inspection snaps to real dates, including ties and drags past the edges",()=>{
  const xs=[0,.125,.875,1];
  assert.deepEqual([-.5,.0625,.08,.5,.51,.88,1.2].map(x=>nearestPoint(xs,x)),[0,0,1,1,2,2,3]);
  assert.equal(nearestPoint([.5],1),0);
});

const book=events=>({version:1,rows:[],budget:0,events});
const start={date:"2022-01-01",kind:"value",amount:10000};
const end={date:"2023-01-01",kind:"value",amount:16000};
const incoming={date:end.date,kind:"in",amount:5000};
const near=(value,expected)=>assert.ok(Math.abs(value-expected)<1e-6);

test("A late deposit on a valuation date agrees with annual and monthly returns",()=>{
  const history=Object.freeze([start,end,incoming]);
  const expected=progress([start,incoming,end]);
  for(const events of [history, [...history].reverse(), normalizeBook(book(history)).events]){
    const r=progress(events);
    assert.deepEqual(r,expected);
    assert.deepEqual([r.end.basis,r.end.profit,r.pending],[15000,1000,0]);
    near(r.rate,10);
    const report=ledger(events);
    near(report.twr,10);
    near(report.openingTwr,100*10/150);
    assert.deepEqual([report.months[0].inflow,report.months[0].profit],[5000,1000]);
  }
  const html=progressPanel(book(history),0);
  assert.match(html,/净投入含期初<\/small>150\.00/);
  assert.match(html,/期间净收益<\/small>\+10\.00/);
  assert.match(html,/10\.00%/);
  assert.doesNotMatch(html,/笔进出/);
});

test("Same-day payouts and withdrawals count once, later money remains pending",()=>{
  const payout={date:end.date,kind:"dividend",amount:150,orderId:"A"};
  const sale={date:end.date,kind:"out",amount:2000,orderId:"B"};
  const after={date:"2023-01-02",kind:"in",amount:600};
  const closing={...end,amount:8850};
  const loaded=normalizeBook(book([after,start,closing,payout,sale]));
  assert.deepEqual(loaded.events,[start,payout,sale,closing,after]);
  const r=progress(loaded.events);
  assert.deepEqual([r.end.dividends,r.end.drawn,r.end.basis,r.end.profit,r.pending],[150,2000,7850,1000,1]);
  near(r.rate,10);
  assert.match(progressPanel(loaded,0),/期末之后还有 1 笔/);
  const complete=progress([...loaded.events,{...after,kind:"value",amount:9450}]);
  assert.deepEqual([complete.pending,complete.end.profit],[0,1000]);
});

test("Reading an older backup normalizes event order without writing to storage",()=>{
  const raw=JSON.stringify(book([start,end,incoming]));
  let writes=0;
  const store=fundStore(null,()=>({getItem:()=>raw,setItem:()=>{writes++;}}));
  assert.deepEqual(store.read().book.events,[start,incoming,end]);
  assert.deepEqual(JSON.parse(store.exportJSON()).events,[start,incoming,end]);
  assert.equal(writes,0);
  assert.throws(()=>normalizeBook(book([start,{...incoming,date:start.date}])),/期初/);
  assert.throws(()=>normalizeBook(book([start,end,incoming,end])),/同一天/);
});

test("Empty, opening-only and short histories do not suggest an annual return",()=>{
  const empty=progressPanel(book([]),10000);
  assert.match(empty,/尚未建立期初/);
  assert.doesNotMatch(empty,/fd-facts|fd-trend|0\.00%/);
  const opening=progressPanel(book([{...start,date:today()}]),0);
  assert.match(opening,/明天起可继续记账/);
  assert.doesNotMatch(opening,/fd-facts|fd-trend/);
  const short=progressPanel(book([start,{...end,date:"2022-01-02"}]),0);
  assert.match(short,/记录满 365 天再显示/);
  assert.match(short,/min="2022-01-02"/);
  assert.doesNotMatch(short,/0\.00%/);
});
