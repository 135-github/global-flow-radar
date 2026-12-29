const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "2ec164c9c377") {
  target.searchParams.set("gfr", "2ec164c9c377");
  location.replace(target.href);
} else {
  import("./main-BSOFckd2.js");
}
