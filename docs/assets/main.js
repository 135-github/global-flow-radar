const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "a512151384a3") {
  target.searchParams.set("gfr", "a512151384a3");
  location.replace(target.href);
} else {
  import("./main-BYY5Rfe4.js");
}
