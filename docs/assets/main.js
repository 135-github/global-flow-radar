const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "eab2589f0af6") {
  target.searchParams.set("gfr", "eab2589f0af6");
  location.replace(target.href);
} else {
  import("./main-Df2wmCe0.js");
}
