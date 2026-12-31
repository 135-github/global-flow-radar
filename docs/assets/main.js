const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "af9819ccc6e5") {
  target.searchParams.set("gfr", "af9819ccc6e5");
  location.replace(target.href);
} else {
  import("./main-DyK4o1DG.js");
}
