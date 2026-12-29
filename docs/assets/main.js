const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "4b28ae65f04c") {
  target.searchParams.set("gfr", "4b28ae65f04c");
  location.replace(target.href);
} else {
  import("./main-DNsLEzb_.js");
}
