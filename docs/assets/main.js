const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "67863e11561e") {
  target.searchParams.set("gfr", "67863e11561e");
  location.replace(target.href);
} else {
  import("./main-PIt581mG.js");
}
