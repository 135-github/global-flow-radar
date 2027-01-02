const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "580acb30a2c0") {
  target.searchParams.set("gfr", "580acb30a2c0");
  location.replace(target.href);
} else {
  import("./main-gx0Y7Jr9.js");
}
