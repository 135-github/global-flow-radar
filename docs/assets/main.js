const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "6da2d598ca29") {
  target.searchParams.set("gfr", "6da2d598ca29");
  location.replace(target.href);
} else {
  import("./main-J-GlqxVd.js");
}
