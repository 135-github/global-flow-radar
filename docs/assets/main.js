const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "5626d0f73ce8") {
  target.searchParams.set("gfr", "5626d0f73ce8");
  location.replace(target.href);
} else {
  import("./main-UF38TebM.js");
}
