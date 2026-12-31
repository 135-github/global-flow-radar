const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "656bd3117e5f") {
  target.searchParams.set("gfr", "656bd3117e5f");
  location.replace(target.href);
} else {
  import("./main-Bz94ZD1g.js");
}
