const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "a5612365d401") {
  target.searchParams.set("gfr", "a5612365d401");
  location.replace(target.href);
} else {
  import("./main-pLfAlyLY.js");
}
