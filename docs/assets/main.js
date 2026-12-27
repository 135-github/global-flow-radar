const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "d096724b189f") {
  target.searchParams.set("gfr", "d096724b189f");
  location.replace(target.href);
} else {
  import("./main-Bao_iGy5.js");
}
