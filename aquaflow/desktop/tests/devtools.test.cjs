// DevTools must stay closed at startup unless a developer opts in with AQUAFLOW_DEVTOOLS=1.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { shouldOpenDevToolsAtStartup } = require("../devtools");

test("unset, empty or missing env keeps DevTools closed", () => {
  assert.equal(shouldOpenDevToolsAtStartup({}), false);
  assert.equal(shouldOpenDevToolsAtStartup({ AQUAFLOW_DEVTOOLS: undefined }), false);
  assert.equal(shouldOpenDevToolsAtStartup({ AQUAFLOW_DEVTOOLS: "" }), false);
  assert.equal(shouldOpenDevToolsAtStartup(undefined), false);
  assert.equal(shouldOpenDevToolsAtStartup(null), false);
});

test("explicit off values keep DevTools closed", () => {
  for (const v of ["0", "false", "no", "off", "OFF"]) {
    assert.equal(shouldOpenDevToolsAtStartup({ AQUAFLOW_DEVTOOLS: v }), false, v);
  }
});

test("1 / true / yes / on (any case) open DevTools", () => {
  for (const v of ["1", "true", "TRUE", "True", "yes", "YES", "on", "On", " 1 "]) {
    assert.equal(shouldOpenDevToolsAtStartup({ AQUAFLOW_DEVTOOLS: v }), true, JSON.stringify(v));
  }
});

test("junk values keep DevTools closed", () => {
  for (const v of ["2", "-1", "enable", "y", "t", "truee", "maybe", "1 0"]) {
    assert.equal(shouldOpenDevToolsAtStartup({ AQUAFLOW_DEVTOOLS: v }), false, JSON.stringify(v));
  }
  assert.equal(shouldOpenDevToolsAtStartup({ AQUAFLOW_DEVTOOLS: 1 }), false, "non-string is ignored");
});

test("main.js uses the helper, menu offers Toggle Developer Tools, builder packs devtools.js", () => {
  const dir = path.join(__dirname, "..");
  const main = fs.readFileSync(path.join(dir, "main.js"), "utf8");
  const menu = fs.readFileSync(path.join(dir, "menu.js"), "utf8");
  const builder = fs.readFileSync(path.join(dir, "electron-builder.yml"), "utf8");
  assert.match(main, /require\("\.\/devtools"\)/);
  assert.match(main, /shouldOpenDevToolsAtStartup\(process\.env\)/);
  assert.doesNotMatch(main, /AQUAFLOW_DEVTOOLS !== "0"/);
  assert.match(menu, /role: "toggleDevTools"/);
  assert.match(builder, /- devtools\.js/);
});
