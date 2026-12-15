import unittest
import sys
from datetime import date, timedelta
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import dashboard
import fetch_data as fd


class MarketDeskTests(unittest.TestCase):
    def test_returns_use_previous_year_end(self):
        rows = [["2025-12-30",0,0,0,8],["2025-12-31",0,0,0,10],
                ["2026-01-02",0,0,0,11],["2026-01-05",0,0,0,12]]
        r = dashboard.returns(rows)
        self.assertEqual(r["ytd"], {"start":"2025-12-31","pct":20})
        self.assertEqual(r["1"]["pct"],9.09)
        self.assertNotIn("year",r)
        self.assertNotIn("5",r)

    def test_lookback_does_not_guess_missing_basis(self):
        rows = [[(date(2025,1,1)+timedelta(days=i)).isoformat(),0,0,0,10+i] for i in range(366)]
        self.assertEqual(dashboard.returns(rows)["year"]["start"],"2025-01-01")
        self.assertEqual(dashboard.returns(rows)["60"]["start"],rows[-61][0])
        self.assertNotIn("year",dashboard.returns(rows[15:]))
        rows[-6][4] = 0
        self.assertNotIn("5",dashboard.returns(rows))

    def test_prior_is_disjoint_and_respects_anchor(self):
        rows = [[str(i),0,i] for i in range(1,8)]
        self.assertEqual(dashboard.rolling_pair(rows,"6",3),(15,6))
        rows[2][2]=None
        self.assertEqual(dashboard.rolling_pair(rows,"6",3),(15,None))
        rows[5][2]=None
        self.assertEqual(dashboard.rolling_pair(rows,"6",3),(None,None))
        self.assertEqual(dashboard.rolling_pair(rows,"9",1),(None,None))

    def test_snapshot_all_returns_and_totals(self):
        latest=fd.load_json(fd.LATEST_PATH)
        d=latest["dashboard"]
        self.assertEqual(sorted(sum(d["groups"].values(),[])), sorted(x["code"] for x in latest["cn_etfs"]))
        for key,values in d["returns"].items():
            snap=fd.load_json(fd.HIST_DIR / (key+".json"))
            self.assertEqual(values,dashboard.returns(snap["bars"]))
            if key in d["flows"]:
                for n in dashboard.WINDOWS:
                    self.assertEqual(tuple(d["flows"][key][str(n)]),dashboard.rolling_pair(
                        snap["etf_flows"],d["anchor"],n))
