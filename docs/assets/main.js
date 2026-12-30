const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "952360b32792") {
  target.searchParams.set("gfr", "952360b32792");
  location.replace(target.href);
} else {
  import("./main-CMuxUe_q.js");
}
