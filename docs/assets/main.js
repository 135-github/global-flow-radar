const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "13c7a8d31080") {
  target.searchParams.set("gfr", "13c7a8d31080");
  location.replace(target.href);
} else {
  import("./main-CSValzOm.js");
}
