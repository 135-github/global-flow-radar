const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "eabcefbc9a5d") {
  target.searchParams.set("gfr", "eabcefbc9a5d");
  location.replace(target.href);
} else {
  import("./main-CwLxRXqL.js");
}
