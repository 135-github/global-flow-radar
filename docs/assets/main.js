const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "c79cae66cfd5") {
  target.searchParams.set("gfr", "c79cae66cfd5");
  location.replace(target.href);
} else {
  import("./main-CYD5NdcK.js");
}
