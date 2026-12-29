const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "ae83b4a32f23") {
  target.searchParams.set("gfr", "ae83b4a32f23");
  location.replace(target.href);
} else {
  import("./main-BuCjRYTw.js");
}
