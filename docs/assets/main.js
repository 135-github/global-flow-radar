const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "a9d4411a0d3a") {
  target.searchParams.set("gfr", "a9d4411a0d3a");
  location.replace(target.href);
} else {
  import("./main-DwHqdlYx.js");
}
