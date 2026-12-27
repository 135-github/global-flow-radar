const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "13d274e1ab2f") {
  target.searchParams.set("gfr", "13d274e1ab2f");
  location.replace(target.href);
} else {
  import("./main-BoIxT2zH.js");
}
