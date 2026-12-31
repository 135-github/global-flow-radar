const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "162e5ad86576") {
  target.searchParams.set("gfr", "162e5ad86576");
  location.replace(target.href);
} else {
  import("./main-D2emfdQf.js");
}
