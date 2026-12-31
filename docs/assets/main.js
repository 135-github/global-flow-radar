const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "70973470559b") {
  target.searchParams.set("gfr", "70973470559b");
  location.replace(target.href);
} else {
  import("./main-BNtvBwWq.js");
}
