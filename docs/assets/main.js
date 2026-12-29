const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "6862c8433779") {
  target.searchParams.set("gfr", "6862c8433779");
  location.replace(target.href);
} else {
  import("./main-BNqZ8CBH.js");
}
