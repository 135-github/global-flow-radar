const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "7a7b7b685445") {
  target.searchParams.set("gfr", "7a7b7b685445");
  location.replace(target.href);
} else {
  import("./main-tAaCYsxQ.js");
}
