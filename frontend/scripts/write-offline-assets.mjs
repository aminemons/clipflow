import { readdir, writeFile } from "node:fs/promises";

const assets = (await readdir(new URL("../dist/assets/", import.meta.url), { withFileTypes: true }))
  .filter(entry => entry.isFile() && /\.(css|js)$/.test(entry.name))
  .map(entry => "/assets/" + entry.name)
  .sort();

await writeFile(new URL("../dist/clipflow-assets.json", import.meta.url), JSON.stringify(assets));
