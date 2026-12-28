const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "fc95de7b68a3") {
  target.searchParams.set("gfr", "fc95de7b68a3");
  location.replace(target.href);
} else {
  import("./main-BbUg_5li.js");
}
