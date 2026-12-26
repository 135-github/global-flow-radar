const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "ad4ef007a8c8") {
  target.searchParams.set("gfr", "ad4ef007a8c8");
  location.replace(target.href);
} else {
  import("./main-DjaBvYpy.js");
}
