const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "ba9a3dd0256b") {
  target.searchParams.set("gfr", "ba9a3dd0256b");
  location.replace(target.href);
} else {
  import("./main-VaRJ_tPL.js");
}
