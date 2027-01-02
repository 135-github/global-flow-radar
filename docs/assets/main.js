const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "0a8a17e9825c") {
  target.searchParams.set("gfr", "0a8a17e9825c");
  location.replace(target.href);
} else {
  import("./main-gx0Y7Jr9.js");
}
