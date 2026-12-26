const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "11c0a17aad83") {
  target.searchParams.set("gfr", "11c0a17aad83");
  location.replace(target.href);
} else {
  import("./main-BMeD6p7D.js");
}
