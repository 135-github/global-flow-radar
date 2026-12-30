const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "6709eadc8a9e") {
  target.searchParams.set("gfr", "6709eadc8a9e");
  location.replace(target.href);
} else {
  import("./main-BKsEr5-k.js");
}
