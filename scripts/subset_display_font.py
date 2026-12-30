"""Build the two non-overlapping Chinese display subsets. See docs/art/OFL.txt."""
from pathlib import Path
import hashlib
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "docs" / "art"
SHA = "050080d9255a86808f2945bffac582b31ef32bc36411ce29563b4961670c66f9"


def emit(source, name, chars):
    font = TTFont(source, recalcTimestamp=False)
    opts = subset.Options()
    opts.name_IDs = ["*"]
    opts.layout_features = []
    opts.hinting = False
    sub = subset.Subsetter(options=opts)
    sub.populate(text="".join(sorted(chars)))
    sub.subset(font)
    instantiateVariableFont(font, {"wght": 670}, inplace=True)
    names = font["name"]
    for key, value in {1:"Radar Display SC", 2:"Regular", 4:"Radar Display SC",
                       6:"RadarDisplaySC-" + name, 13:(ART / "OFL.txt").read_text("utf8"),
                       16:"Radar Display SC", 17:"Regular"}.items():
        names.removeNames(nameID=key)
        names.setName(value, key, 3, 1, 0x409)
    font.flavor = "woff2"
    path = ART / ("display-" + name + ".woff2")
    font.save(path)
    points = set(TTFont(path).getBestCmap())
    assert points == set(map(ord, chars))
    print(name, len(chars), path.stat().st_size)


def build(source):
    if hashlib.sha256(source.read_bytes()).hexdigest() != SHA:
        raise ValueError("Unexpected Noto Serif SC source revision")
    html = (ROOT / "src/index.html").read_text("utf8")
    views = ROOT / "docs/js/views"
    # Only the opening titles and permanent navigation need a font on first view.
    primary = set("全球资金雷达我的基金建立长期组合按类别选基金资产配置试算新增资金分配下一笔怎么投真实复利追踪持仓明细资产分布场外基金清单基金优选配置记录本次预算分解跟踪清单看影响市场变化挑重复方向")
    primary.update("构建长期投资组合账户管理持有合计从第一只开始元按方向每分配建议盈亏增长价值欢迎使用收盘走势添加第一笔持仓与盈亏我的自选配置总览")
    text = "\n".join([html, *(p.read_text("utf8") for p in views.glob("*.js"))])
    titles = re.findall(r"<h[123]\b[^>]*>(.*?)</h[123]>", text, re.S)
    titles += re.findall(r'<button [^>]*role="tab"[^>]*title="([^"]+)"', html)
    titles += ["标的详情行情探索市场总览海外宽基股票债券黄金政策利率研究分析数据设置风险管理全球资产自选观察回测与组合"]
    other = set(re.findall(r"[\u4e00-\u9fff]", "".join(titles))) - primary
    emit(source, "core", primary)
    emit(source, "research", other)


if __name__ == "__main__":
    build(Path(sys.argv[1]))
