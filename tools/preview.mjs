#!/usr/bin/env node
/**
 * Serves the features' pages locally on mock data, so UI and logic changes can be checked
 * without publishing web resources and without signing in.
 *
 *   pnpm dv:preview                         first feature, http://localhost:5600/
 *   pnpm dv:preview quick-task              that feature
 *   pnpm dv:preview quick-task --port 5700 --data test/fixtures/mock-data.json
 *
 * Every feature in webresources.config.mjs is served (/?feature=<name> switches). Page
 * scripts are rebuilt on save and the page reloads by itself. Writes are never sent
 * anywhere: they are logged. Data comes from tools/preview/mock-data.json by default.
 */
import esbuild from "esbuild";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { bundleOptions, featureFiles, joinCss, loadConfig, projectDir, writeBundles } from "./features.mjs";
import { defaultMockDataFile, metadataResponse, readMockData } from "./preview/mock-metadata.mjs";

const previewDir = path.join(projectDir, "tools", "preview");
const outDir = path.join(projectDir, "tools", ".out", "preview");
const args = process.argv.slice(2).filter((arg) => arg !== "--");
const option = (flag) => (args.includes(flag) ? args.splice(args.indexOf(flag), 2)[1] : undefined);
const port = Number(option("--port")) || 5600;
const dataOption = option("--data");
const dataFile = dataOption ? path.resolve(dataOption) : defaultMockDataFile;

const config = await loadConfig();
const features = Object.fromEntries(config.features.map((name) => [name, featureFiles(config, name)]));
const defaultFeature = args[0] || config.features[0];
if (!features[defaultFeature]) {
  console.error(`Unknown feature "${defaultFeature}". Features: ${config.features.join(", ")}`);
  process.exit(1);
}

const reloadClients = new Set();
const notifyReload = () => {
  for (const client of reloadClients) client.write("event: reload\ndata: x\n\n");
};

const entryPoints = Object.fromEntries(
  Object.values(features)
    .filter((f) => f.script)
    .map((f) => [`${f.name}/page`, f.script.entry]),
);
// The CSS of the components each page uses, by feature (from the last build)
const componentCss = {};
const context = await esbuild.context({
  ...bundleOptions(config),
  entryPoints,
  sourcemap: "inline",
  outdir: outDir,
  plugins: [
    {
      name: "reload",
      setup(build) {
        build.onEnd((result) => {
          if (result.errors.length) return;
          const css = writeBundles(result);
          for (const name of Object.keys(features))
            componentCss[name] = css.get(path.join(outDir, name, "page.css")) ?? "";
          console.log(`[${new Date().toLocaleTimeString()}] pages rebuilt`);
          notifyReload();
        });
      },
    },
  ],
});
await context.watch();

// HTML, CSS and mock data are read on each request, so a reload is enough after saving them.
// A feature with only a command (no page folder) has nothing to watch.
let reloadTimer;
const watched = [...Object.values(features).map((f) => f.pageDir), previewDir, path.dirname(dataFile)];
for (const dir of watched.filter((d) => fs.existsSync(d))) {
  fs.watch(dir, (_event, name) => {
    if (name && /\.(html|css|json)$/.test(name)) {
      clearTimeout(reloadTimer);
      reloadTimer = setTimeout(notifyReload, 100);
    }
  });
}

const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json" };
const send = (res, type, body, status = 200) => {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
};

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    try {
      if (url.pathname.startsWith("/api/data/")) {
        const { status, body } = metadataResponse(
          decodeURIComponent(url.pathname + url.search),
          readMockData(dataFile),
        );
        return send(res, "application/json", JSON.stringify(body), status);
      }
      const featurePath = url.pathname.match(/^\/features\/([a-z0-9-]+)\/(page\.(?:html|css|js))$/);
      if (featurePath) {
        const [, name, file] = featurePath;
        const feature = features[name];
        if (!feature) return send(res, "text/plain", `Unknown feature ${name}`, 404);
        if (file === "page.css") return send(res, types[".css"], joinCss(componentCss[name] ?? "", feature));
        const source = file === "page.js" ? path.join(outDir, name, "page.js") : path.join(feature.pageDir, file);
        return send(res, types[path.extname(file)], fs.readFileSync(source));
      }
      switch (url.pathname) {
        case "/": {
          const name = url.searchParams.get("feature") || defaultFeature;
          if (!features[name]) return send(res, "text/plain", `Unknown feature ${name}`, 404);
          const html = fs
            .readFileSync(path.join(previewDir, "host.html"), "utf8")
            .replaceAll("__FEATURE__", name)
            .replace("__DATA_FILE__", path.relative(projectDir, dataFile).replace(/\\/g, "/"))
            .replace("__MOCK_DATA__", JSON.stringify(readMockData(dataFile)));
          return send(res, "text/html", html);
        }
        case "/host.css":
          return send(res, "text/css", fs.readFileSync(path.join(previewDir, "host.css")));
        case "/mock-filter.js":
        case "/mock-query.js":
        case "/mock-persist.js":
        case "/mock-xrm.js":
          return send(res, "text/javascript", fs.readFileSync(path.join(previewDir, url.pathname.slice(1))));
        case "/__reload":
          res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
          res.write(": connected\n\n");
          reloadClients.add(res);
          req.on("close", () => reloadClients.delete(res));
          return;
        case "/__log": {
          let body = "";
          for await (const chunk of req) body += chunk;
          console.log(`[${new Date().toLocaleTimeString()}] ${body}`);
          return res.end();
        }
      }
      send(res, "text/plain", "Not found", 404);
    } catch (error) {
      console.error(error);
      send(res, "text/plain", String(error?.message || error), 500);
    }
  })
  .listen(port, "127.0.0.1", () => {
    console.log(`Preview on mock data: http://localhost:${port}/?feature=${defaultFeature}`);
  });
