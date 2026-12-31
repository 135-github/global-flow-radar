const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "c60cc9288cc5") {
  target.searchParams.set("gfr", "c60cc9288cc5");
  location.replace(target.href);
} else {
  import("./main-BKFhavxQ.js");
}
