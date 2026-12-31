import json
import os
import sys
import unittest
from datetime import date, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import ohlcv_providers as op
import schedule_check as schedule


def at(day, clock):
    return datetime.fromisoformat(f"2026-12-{day}T{clock}:00+08:00")


class WindowChecks(unittest.TestCase):
    def setUp(self):
        self.meta = dict(release=schedule.RELEASE, collection_started_at=at(28, "09:20").isoformat(),
                         market_dates=dict(CN="2026-12-25", HK="2026-12-24", US="2026-12-24"))
        self.snapshot = dict(meta=self.meta, batch_id="same", cn_etfs=[])

    def test_delayed_check_uses_actual_window_and_avoids_repeats(self):
        cron = "41 4 * * 1-5"
        self.assertFalse(schedule.plan(cron, self.snapshot, at(28, "12:43"))[0])
        self.assertTrue(schedule.plan(cron, self.snapshot, at(28, "17:45"))[0])
        self.meta["collection_started_at"] = at(28, "16:31").isoformat()
        self.meta["market_dates"] = dict(CN="2026-12-28", HK="2026-12-28", US="2026-12-24")
        with patch.object(schedule, "etf_catchup_needed", return_value=False):
            self.assertFalse(schedule.plan(cron, self.snapshot, at(28, "17:45"))[0])
            self.assertTrue(schedule.plan(cron, self.snapshot, at(28, "21:40"))[0])
        self.assertTrue(schedule.plan("11 19 * * 1-5", self.snapshot, at(29, "03:12"))[0])
        self.assertTrue(schedule.plan("11 11 * * 1-5", self.snapshot, at(29, "07:12"))[0])

    def test_weekend_and_midnight_follow_utc_weekdays(self):
        self.assertEqual(schedule.planned_start("37 16 * * 1-5", at(28,"00:45")), at(26,"00:37"))
        self.assertEqual(schedule.planned_start("37 13 * * 1-5", at(29,"07:30")), at(28,"21:37"))
        self.assertFalse(schedule.plan("11 19 * * 1-5", self.snapshot, at(27,"12:00"))[0])

    def test_external_clock_deduplicates_and_checks_real_trading_day(self):
        self.assertTrue(schedule.cloud_plan(self.snapshot, at(28,"16:40"))[0])
        self.meta["collection_started_at"] = at(28,"16:31").isoformat()
        self.assertFalse(schedule.cloud_plan(self.snapshot, at(28,"16:50"))[0])
        self.assertTrue(schedule.cloud_plan(self.snapshot, at(28,"17:15"))[0])
        self.meta["market_dates"] = dict(CN="2026-12-28", HK="2026-12-28", US="2026-12-24")
        with patch.object(schedule, "etf_catchup_needed", return_value=False):
            self.assertFalse(schedule.cloud_plan(self.snapshot, at(28,"17:15"))[0])
        self.assertTrue(schedule.cloud_plan(self.snapshot, at(28,"17:15"))[0])
        self.assertFalse(schedule.cloud_plan(None, at(27,"12:00"))[0])

    def test_external_report_keeps_the_window_separate_from_start_time(self):
        with TemporaryDirectory() as d:
            env = Path(d)/"env"
            with patch.dict(os.environ, GITHUB_ENV=str(env), GITHUB_STEP_SUMMARY=""):
                schedule.report_plan(None,at(29,"00:08"),False,"covered",True)
            info=json.loads(env.read_text(encoding="utf8").split("=",1)[1])
            self.assertEqual(info['trigger'],'external')
            self.assertEqual(info['window'],at(28,"21:37").isoformat())
            self.assertNotIn("delay",info)

    def test_delay_and_skip_visible_without_a_new_batch(self):
        with TemporaryDirectory() as d:
            env, summary = Path(d)/"env", Path(d)/"step"
            with patch.dict(os.environ, GITHUB_ENV=str(env), GITHUB_STEP_SUMMARY=str(summary),
                            GITHUB_EVENT_NAME="schedule"):
                schedule.report_plan("37 13 * * 1-5", at(29,"07:30"), False, "already collected")
            timing = json.loads(env.read_text(encoding="utf8").split("=",1)[1])
            self.assertEqual(timing["delay"], 593)
            self.assertEqual(timing["trigger"], "schedule")
            self.assertIn("跳过采集", summary.read_text(encoding="utf8"))

    @patch("schedule_check.em_history", side_effect=TimeoutError)
    @patch("schedule_check.sina_nav")
    def test_secondary_nav_only_when_same_batch_and_overlap_agree(self, sina, primary):
        day, prev = "2026-12-28", "2026-12-25"
        self.snapshot["cn_etfs"] = [{"code":"513100", "nav":None}]
        report = dict(batch_id="same", target=day, recent={prev:{"513100":{"nav":1.8681}}})
        def probe():
            return schedule.published_nav_gaps(self.snapshot, day, report)
        for invalid in [{day:1.87}, {day:1.87,prev:1.5}, {prev:1.8681}, {prev:1.8681, day:0}]:
            sina.return_value = invalid
            self.assertEqual(probe(), [])
        sina.return_value = {day:1.87, prev:1.8681}
        self.assertEqual(probe(), ["513100"])
        report["recent"][prev]["513100"]["source"] = "新浪基金"
        self.assertEqual(probe(), [])
        report["recent"][prev]["513100"].pop("source")
        report["batch_id"] = "older"
        self.assertEqual(probe(), [])
        self.assertEqual(sina.call_count,5)


class RecentQuotes(unittest.TestCase):
    def test_post_close_pair_requires_matching_market_day_price_and_volume(self):
        q, s = [""]*35, [""]*33
        q[2:7] = ["159919","4.112","4.096","4.100","2278814"]
        q[30],q[33],q[34] = "20261229152600","4.126","4.095"
        s[1:6] = ["4.100","4.096","4.112","4.126","4.095"]
        s[8],s[30],s[31],s[32] = "227881424","2026-12-29","15:26:00","00"
        def probe():
            get = Mock(side_effect=['v_sz159919="'+'~'.join(q)+'";','var hq_str_sz159919="'+','.join(s)+'";'])
            return op.etf_close_pairs(["sz159919"],"2026-12-29",get)
        pair = probe()["159919"]
        self.assertEqual(pair[1],["2026-12-29",4.1,4.126,4.095,4.112,227881424])
        self.assertEqual(pair[2][5],227881400)
        for fields,i,v in [(s,31,"14:59:59"),(q,30,"20261228150000"),(q,3,"4.110"),
                           (q,2,"159915"),(s,8,"0"),(q,6,"227881424"),(q,4,"4.1"),(s,32,"01")]:
            old=fields[i]
            fields[i]=v
            self.assertFalse(probe())
            fields[i]=old

    def test_continuity_and_tick_precision(self):
        pair=(4.096, ["2026-12-29",4.1,4.126,4.095,4.112,100], ["2026-12-29",4.1,4.126,4.095,4.112,100])
        def bars(day,price):
            return [self.old[-1],[day,4.1,4.13,4.09,price,100]]
        for day,price in [("2026-12-28",4.096),("2026-12-29",4.11)]:
            self.assertEqual(op.with_settled_close(bars(day,price),pair)[-1],pair[1])
        for day,price in [("2026-12-25",4.096),("2026-12-28",4.085),("2026-12-29",4.113)]:
            self.assertIsNone(op.with_settled_close(bars(day,price),pair))
        raw = [{"day":"2026-12-28","close":124.759,"volume":100}]
        self.assertEqual(op.fetch_sina_etf_closes("sh511090",http_get=Mock(return_value=json.dumps(raw)))[0][4],124.759)

    def test_recent_index_turnover_needs_matching_close_and_scale(self):
        import fetch_data as fd
        bars = self.old
        meta = {"id":"000001","qt":"sh000001","vol_mult":100}
        old = {"unit":"shares","rows":{r[0]:[r[4],100] for r in bars[:-1]}}
        for price,vol,expected in [(10,500,500),(11,500,None),(10,500000,None)]:
            tail = [bars[-1][:4]+[price,vol]]
            with patch.object(fd,"fetch_tencent_fqkline_daily",side_effect=[tail,[]]):
                got,_=fd.verified_index_bars(meta,bars,"Yahoo",old)
                self.assertEqual(got[-1][5],expected)

    def setUp(self):
        end = date(2026,12,24)
        self.old = [[(end - timedelta(days=i)).isoformat(),10,11,9,10,100] for i in range(370,-1,-1)
                    if (end - timedelta(days=i)).weekday()<5]
        self.day = "2026-12-28"
        self.tail = [r[:] for r in self.old[-5:]] + [[self.day,10,11,9,10.2,120]]

    def extend(self):
        return op.extend_etf_history(self.old, self.tail, self.day, "HK")

    def test_hk_holiday_and_intraday_tail(self):
        self.tail.append(["2026-12-29",10,12,9,11,150])
        self.assertEqual(self.extend(),self.old+self.tail[-2:-1])
        self.assertFalse(op.extend_etf_history(self.old, self.tail, self.day, "CN"))
        self.assertFalse(op.extend_etf_history(self.old, self.tail, "2026-12-25", "HK"))

    def test_mismatched_prices_volume_units_gaps_and_splits_reject_extension(self):
        for index,field,value in [(-5,4,9.9),(-2,5,10000),(-1,5,0),(-1,4,20),(-1,0,"2026-12-29")]:
            row = self.tail[index]
            copy = row[:]
            row[field] = value
            self.assertEqual(self.extend(),[])
            row[:] = copy
        self.tail.pop(1)
        self.assertEqual(self.extend(),[])

    def test_short_request_avoids_old_chunks_and_rejects_bad_candles(self):
        for rows in [[["2026-12-28",10,10,11,9,120]], [["2026-12-28",10,12,11,9,120]],
                     [["2026-12-28",10,10,11,9,120]]*2]:
            get = Mock(return_value=json.dumps({"data":{"hk02828":{"qfqday":rows}}}))
            bars = op.fetch_tencent_fqkline_daily("hk02828", recent=40, http_get=get,
                                                  now_dt=at(29,"11:00"))
            self.assertEqual(get.call_count,1)
            self.assertTrue(get.call_args.args[0].endswith(",day,,,40,qfq"))
            self.assertEqual(bool(bars),len(rows)==1 and rows[0][2]==10)

    def test_live_history_path_and_safe_fallback(self):
        with TemporaryDirectory() as d:
            (Path(d)/"2828.json").write_text(json.dumps({"bars":self.old}))
            for ok in (True,False):
                quote = Mock(side_effect=[self.tail] if ok else [[],[]])
                rows, label, _, cached = op.fetch_daily_bars_with_fallback(
                    symbol_id="2828", yf_symbol="2828.HK", qt_kline="hk02828", hist_dir=Path(d),
                    recent_market="HK", require_traded_close=True, closed_through=self.day,
                    yf_fn=Mock(return_value=[]), yf_direct_fn=Mock(return_value=[]), qt_fn=quote)
                self.assertEqual(cached,not ok)
                self.assertEqual(quote.call_count,1 if ok else 2)
                self.assertEqual(rows[-1],self.tail[-1] if ok else self.old[-1])
                self.assertEqual("近期日线" in label, ok)
