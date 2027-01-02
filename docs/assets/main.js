const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "652a2675c3d3") {
  target.searchParams.set("gfr", "652a2675c3d3");
  location.replace(target.href);
} else {
  import("./main-DUeR9mDR.js");
}
