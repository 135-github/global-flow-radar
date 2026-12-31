const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "3cd7ff0ce87c") {
  target.searchParams.set("gfr", "3cd7ff0ce87c");
  location.replace(target.href);
} else {
  import("./main-BhAJRx1P.js");
}
