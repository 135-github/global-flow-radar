const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "209f73b4e83d") {
  target.searchParams.set("gfr", "209f73b4e83d");
  location.replace(target.href);
} else {
  import("./main-BicbN4TH.js");
}
