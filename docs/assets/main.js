const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "4fa1e4493587") {
  target.searchParams.set("gfr", "4fa1e4493587");
  location.replace(target.href);
} else {
  import("./main-CYM5D4K7.js");
}
