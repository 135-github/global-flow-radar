const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "30a91507e8c5") {
  target.searchParams.set("gfr", "30a91507e8c5");
  location.replace(target.href);
} else {
  import("./main-DtKQpstm.js");
}
