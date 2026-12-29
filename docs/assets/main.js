const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "35d25f134440") {
  target.searchParams.set("gfr", "35d25f134440");
  location.replace(target.href);
} else {
  import("./main-BtFHJTCE.js");
}
