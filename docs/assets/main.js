const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "210fceb047af") {
  target.searchParams.set("gfr", "210fceb047af");
  location.replace(target.href);
} else {
  import("./main-CWXlM0uL.js");
}
