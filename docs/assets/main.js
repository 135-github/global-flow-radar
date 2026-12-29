const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "6c1b4d7af41b") {
  target.searchParams.set("gfr", "6c1b4d7af41b");
  location.replace(target.href);
} else {
  import("./main-Ct48kssm.js");
}
