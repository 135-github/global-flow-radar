const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "604a52128428") {
  target.searchParams.set("gfr", "604a52128428");
  location.replace(target.href);
} else {
  import("./main-D7GWdRMf.js");
}
