const fs = require("node:fs"),
  zlib = require("node:zlib"),
  esbuild = require("esbuild");
process.chdir(__dirname);
let b = esbuild.buildSync({
  absWorkingDir: __dirname,
  stdin: {
    contents: fs.readFileSync("main.js", "utf8"),
    resolveDir: __dirname,
  },
  bundle: true,
  write: false,
  minify: true,
  legalComments: "none",
  target: "es2020",
}).outputFiles[0].text;
b = b.replace("__BIKE__", () =>
  zlib.deflateSync(fs.readFileSync("moto.bin")).toString("base64"),
);
let html = fs
  .readFileSync("frame.html", "utf8")
  .replace("/*FONTS*/", () => {
    return [
      ["barlow", "600-normal"],
      ["barlow", "700-normal"],
      ["barlow-condensed", "700-normal"],
      ["barlow-condensed", "800-italic"],
    ]
      .map(
        ([f, v]) =>
          `@font-face{font-family:${f};font-weight:${v.split("-")[0]};font-style:${v.split("-")[1]};src:url('data:font/woff2;base64,${fs.readFileSync("node_modules/@fontsource/" + f + "/files/" + f + "-latin-" + v + ".woff2").toString("base64")}') format("woff2")}`,
      )
      .join("\n");
  })
  .replace("/*GAME*/", () => b.replace(/<\/script/gi, "<\\/script"));
for (const f of ["three", "@fontsource/barlow", "@fontsource/barlow-condensed"])
  html +=
    "\n<!-- " +
    fs
      .readFileSync("node_modules/" + f + "/LICENSE", "utf8")
      .replaceAll("--", "- -") +
    " -->";
const mit = fs
  .readFileSync("node_modules/three/LICENSE", "utf8")
  .split("Permission is hereby granted")[1];
html +=
  "\n<!-- fflate v0.8.2 | MIT | Copyright (c) 2020 Arjun Barrett\nPermission is hereby granted" +
  mit +
  " -->";
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync("dist/index.html", html);
