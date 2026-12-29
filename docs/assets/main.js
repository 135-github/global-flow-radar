const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "a61df13d39f0") {
  target.searchParams.set("gfr", "a61df13d39f0");
  location.replace(target.href);
} else {
  import("./main-JTYrnrdd.js");
}
