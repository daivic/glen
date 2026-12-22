import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import ts from "typescript";
import React from "react";
import { create, act } from "react-test-renderer";
const require = createRequire(import.meta.url);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.__DEV__ = true;
const native = new Proxy(
  {
    StyleSheet: { create: (x) => x },
    Platform: { OS: "android", select: (x) => x.android },
    AppState: { addEventListener: () => ({ remove() {} }) },
    useWindowDimensions: () => ({ width: 390, height: 840 }),
    Dimensions: { get: () => ({ width: 390, height: 840 }) },
  },
  { get: (obj, key) => (key === "__esModule" ? true : (obj[key] ?? key)) },
);
function load(file) {
  const source = fs.readFileSync(file, "utf8");
  const output = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const exports = {};
  function resolve(name) {
    if (
      name === "react-native" ||
      name === "react-native-safe-area-context" ||
      name === "react-native-svg" ||
      name === "@expo/vector-icons"
    )
      return native;
    if (name === "expo-screen-capture") return { usePreventScreenCapture() {} };
    if (name.endsWith(".jpg")) return 1;
    if (!name.startsWith(".")) return require(name);
    const base = new URL(name, "file://" + file).pathname;
    return load(
      [base + ".ts", base + ".tsx", base + "/index.tsx"].find(fs.existsSync),
    );
  }
  new Function("require", "exports", output)(resolve, exports);
  return exports;
}
test("authenticated shell renders both workspaces and switches tabs", async (t) => {
  const data = Object.fromEntries(
    "properties messages notices applications leases repairs payments files expenses complexes channels investments vendors bills entries accounts receipts ledger checks groups bookings models distribution chart journal locks book bank audit checkStatus closes"
      .split(" ")
      .map((k) => [k, []]),
  );
  data.me = [{ user_id: "test", name: "Test", today: "2026-12-22" }];
  data.properties = ["test", "owner"].map((host_id, i) => ({
    property_id: `home${i}`,
    host_id,
    owner: "Owner",
    name: `Home ${i}`,
    address_line1: "1 Example Lane",
    city: "Austin",
    state: "TX",
    zip_code: "78701",
    property_type: "HOME",
    rent_amount: 1350,
    bedrooms: 2,
    bathrooms: 1,
    images: [{ id: "1", url: "/1.jpg" }],
    is_available: true,
    occupied: false,
    booked: false,
    amenities: [],
  }));
  data.groups = [
    {
      property_id: "home0",
      building: "Example",
      unit: "1",
      complex_id: "complex",
    },
  ];
  data.complexes = [{ id: "complex", building: "Example" }];
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(url.endsWith("config") ? { authenticated: true } : data),
  );
  const App = load(new URL("../App.tsx", import.meta.url).pathname).default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(App));
  });
  for (const role of ["lister", "stayer"]) {
    for (let i = 0; i < 5; i++) {
      const tabs = tree.root.findAllByProps({ accessibilityRole: "tab" });
      assert.equal(tabs.length, 5);
      await act(async () => tabs[i].props.onPress());
    }
    await act(async () =>
      tree.root
        .findByProps({ accessibilityLabel: `Switch to ${role}` })
        .props.onPress(),
    );
  }
  await act(async () => tree.unmount());
});
