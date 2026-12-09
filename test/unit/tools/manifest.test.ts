import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

interface Resource {
  name: string;
  file: string;
  type: string;
}
interface EntryPoint {
  library: string;
  entry: string;
}
interface ButtonSpec {
  label?: string;
  labelFr?: string;
  table?: string;
  location?: string;
  function?: string;
  icon?: string;
  tooltip?: string;
  tooltipFr?: string;
  sequence?: number;
}
interface Config {
  prefix: string;
  features: string[];
  buttons?: Record<string, ButtonSpec | ButtonSpec[]>;
}
interface ManifestModule {
  webResources: (listing: string[]) => Resource[];
  commandButtons: (config: Config, entryPoints: EntryPoint[]) => { commands: unknown[]; problems: string[] };
  linksXml: (resources: Resource[], existing?: string) => string;
}

/** tools/build/manifest.mjs is plain JavaScript; load it by URL so TypeScript does not need types for it. */
const load = async () =>
  (await import(/* @vite-ignore */ pathToFileURL(path.resolve("tools/build/manifest.mjs")).href)) as ManifestModule;

const listing = ["p_demo_command.js", "p_demo_page.html", "p_demo_page.css"];
const entryPoints = [{ library: "p_demo_command.js", entry: "Demo.open" }];

describe("build hand-offs", () => {
  it("lists each web resource with its built file and type", async () => {
    const { webResources } = await load();
    expect(webResources(listing)).toEqual([
      { name: "p_demo_command.js", file: "dist/p_demo_command.js", type: "js" },
      { name: "p_demo_page.html", file: "dist/p_demo_page.html", type: "html" },
      { name: "p_demo_page.css", file: "dist/p_demo_page.css", type: "css" },
    ]);
  });

  it("describes a button with the real exported function", async () => {
    const { commandButtons } = await load();
    const config = { prefix: "p", features: ["demo"], buttons: { demo: { label: "Demo", table: "contact" } } };
    expect(commandButtons(config, entryPoints)).toEqual({
      commands: [
        {
          feature: "demo",
          uniqueName: "p_demo_open_contact",
          label: "Demo",
          table: "contact",
          location: "form",
          library: "p_demo_command.js",
          function: "Demo.open",
          parameters: ["PrimaryControl"],
        },
      ],
      problems: [],
    });
  });

  it("passes icon, tooltip, French labels and sequence through when they are set", async () => {
    const { commandButtons } = await load();
    const buttons = {
      demo: {
        label: "Demo",
        labelFr: "Démo",
        table: "contact",
        icon: "$clientsvg:Add",
        tooltip: "Opens it",
        tooltipFr: "L’ouvre",
        sequence: 5,
      },
    };
    const { commands } = commandButtons({ prefix: "p", features: ["demo"], buttons }, entryPoints);
    expect(commands[0]).toMatchObject({
      labelFr: "Démo",
      icon: "$clientsvg:Add",
      tooltip: "Opens it",
      tooltipFr: "L’ouvre",
      sequence: 5,
    });
  });

  it("makes one button per table when a feature lists several", async () => {
    const { commandButtons } = await load();
    const buttons = {
      demo: [
        { label: "Demo", table: "contact" },
        { label: "Demo", table: "pre_plan" },
      ],
    };
    const { commands } = commandButtons({ prefix: "p", features: ["demo"], buttons }, entryPoints);
    expect(commands.map((c) => (c as { uniqueName: string }).uniqueName)).toEqual([
      "p_demo_open_contact",
      "p_demo_open_preplan",
    ]);
  });

  it("reports buttons it cannot make instead of guessing", async () => {
    const { commandButtons } = await load();
    const config = {
      prefix: "p",
      features: ["demo"],
      buttons: { demo: { label: "Demo", table: "contact", function: "missing" }, other: { label: "X" } },
    };
    const { commands, problems } = commandButtons(config, entryPoints);
    expect(commands).toEqual([]);
    expect(problems).toEqual([
      'buttons.demo: command.js does not export a function "missing"',
      'buttons.other: "other" is not in features',
      "buttons.other: label and table are required",
    ]);
  });

  it("writes the links file sorted, with the build command, keeping links and folders made in the tool", async () => {
    const { webResources, linksXml } = await load();
    const existing = [
      "<WebResourcesManagerLinks>",
      '  <Folders>\n    <Folder Name="p_/images" Path="images" />\n  </Folders>',
      '  <Links><Link Name="p_/a/logo.svg" Path="images/logo.svg" /><Link Name="p_demo_page.css" Path="old.css" /></Links>',
      "</WebResourcesManagerLinks>",
    ].join("\n");
    const xml = linksXml(webResources(listing), existing);
    expect(xml).toContain("<BuildCommand>pnpm build</BuildCommand>");
    expect(xml).toContain('<Folder Name="p_/images" Path="images" />');
    expect(xml.match(/<Link Name="[^"]*"/g)).toEqual([
      '<Link Name="p_/a/logo.svg"',
      '<Link Name="p_demo_command.js"',
      '<Link Name="p_demo_page.css"',
      '<Link Name="p_demo_page.html"',
    ]);
    expect(xml).not.toContain("old.css");
  });

  it("drops dist/ links to files no longer built, keeping hand-made ones and own names for built files", async () => {
    const { webResources, linksXml } = await load();
    const resources = webResources(listing);
    const built = resources[0].file;
    const existing = [
      '<WebResourcesManagerLinks><Folders /><Links><Link Name="old_gone_command.js" Path="dist/old_gone_command.js" />',
      '<Link Name="p_gone_page.js" Path="dist\\p_gone_page.js" /><Link Name="p_/a/logo.svg" Path="images/logo.svg" />',
      `<Link Name="p_/legacy/name.js" Path="${built.replaceAll("/", "\\")}" />`,
      "</Links></WebResourcesManagerLinks>",
    ].join("");
    const xml = linksXml(resources, existing);
    expect(xml).not.toContain("gone");
    expect(xml).toContain('<Link Name="p_/a/logo.svg" Path="images/logo.svg" />');
    expect(xml).toContain('<Link Name="p_/legacy/name.js"');
    expect(xml).toContain('<Link Name="p_demo_command.js"');
  });
});
