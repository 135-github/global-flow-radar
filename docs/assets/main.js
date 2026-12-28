const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "c4b46c279060") {
  target.searchParams.set("gfr", "c4b46c279060");
  location.replace(target.href);
} else {
  import("./main--O04qTKi.js");
}
