const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "1ed410ad3023") {
  target.searchParams.set("gfr", "1ed410ad3023");
  location.replace(target.href);
} else {
  import("./main-DzWG1_uF.js");
}
