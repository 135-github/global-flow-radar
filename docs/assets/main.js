const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "aa678b68c5fe") {
  target.searchParams.set("gfr", "aa678b68c5fe");
  location.replace(target.href);
} else {
  import("./main-DX5t7l9f.js");
}
