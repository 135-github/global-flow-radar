const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "7e56a81c274d") {
  target.searchParams.set("gfr", "7e56a81c274d");
  location.replace(target.href);
} else {
  import("./main-C-FJjPJY.js");
}
