const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "185f6dbb5159") {
  target.searchParams.set("gfr", "185f6dbb5159");
  location.replace(target.href);
} else {
  import("./main-B31J5tcl.js");
}
