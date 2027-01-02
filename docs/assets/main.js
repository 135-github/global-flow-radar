const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "65e04f9a9c13") {
  target.searchParams.set("gfr", "65e04f9a9c13");
  location.replace(target.href);
} else {
  import("./main-B2obsdl9.js");
}
