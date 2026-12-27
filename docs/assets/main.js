const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "6c829b57cc7d") {
  target.searchParams.set("gfr", "6c829b57cc7d");
  location.replace(target.href);
} else {
  import("./main-CHLFAQ3b.js");
}
