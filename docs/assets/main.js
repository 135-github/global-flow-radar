const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "13964a9dc098") {
  target.searchParams.set("gfr", "13964a9dc098");
  location.replace(target.href);
} else {
  import("./main-BsZREQt6.js");
}
