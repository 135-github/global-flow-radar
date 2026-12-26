const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "55eda39501ab") {
  target.searchParams.set("gfr", "55eda39501ab");
  location.replace(target.href);
} else {
  import("./main-BYFtPOiB.js");
}
