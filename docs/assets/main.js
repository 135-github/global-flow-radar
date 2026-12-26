const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "7b8f92ab9b85") {
  target.searchParams.set("gfr", "7b8f92ab9b85");
  location.replace(target.href);
} else {
  import("./main-D51UKYTb.js");
}
