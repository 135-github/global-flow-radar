const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "fe6bd1177502") {
  target.searchParams.set("gfr", "fe6bd1177502");
  location.replace(target.href);
} else {
  import("./main-wcJWW8Pr.js");
}
