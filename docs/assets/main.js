const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "db78bfdded7a") {
  target.searchParams.set("gfr", "db78bfdded7a");
  location.replace(target.href);
} else {
  import("./main-CMi3KOjX.js");
}
