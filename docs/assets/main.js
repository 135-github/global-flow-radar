const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "916887f54ae5") {
  target.searchParams.set("gfr", "916887f54ae5");
  location.replace(target.href);
} else {
  import("./main-BFju38wX.js");
}
