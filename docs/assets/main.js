const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "63dee8f113c8") {
  target.searchParams.set("gfr", "63dee8f113c8");
  location.replace(target.href);
} else {
  import("./main-CCO1OXAU.js");
}
