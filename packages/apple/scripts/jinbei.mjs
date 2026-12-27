// jinbei.mjs : turns this folder into Jinbei Studio's Apple TV app, before prepare.mjs and package.sh build it.
import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const REPO = 'JinbeiStudio/jinbeistudio-tv';
const ID = [/io\.github\.viren070(?=\.aiostreams)/g, 'com.jinbeistudio'];

/** Fails on text upstream has changed, so no build goes out under its name. */
function edit(file, changes) {
  const path = join(root, file);
  let text = readFileSync(path, 'utf8');
  for (const [from, to] of changes) {
    const next = text.replaceAll(from, () => to);
    if (next === text) throw new Error(`${file} no longer has ${from}`);
    text = next;
  }
  writeFileSync(path, text);
}

edit('project.yml', [
  ID,
  ['CFBundleDisplayName: AIOStreams', 'CFBundleDisplayName: Jinbei Studio'],
]);
for (const entry of readdirSync(join(root, 'Sources'), {
  recursive: true,
  withFileTypes: true,
})) {
  const path = join(entry.parentPath, entry.name).slice(root.length);
  if (
    entry.name.endsWith('.swift') &&
    readFileSync(join(root, path), 'utf8').includes('io.github.viren070')
  )
    edit(path, [ID]);
}
edit('Sources/Web/PageController.swift', [
  ['AIOStreams could not start', 'Jinbei Studio could not start'],
]);
edit('scripts/feed.mjs', [
  [
    /https:\/\/raw\.githubusercontent\.com\/Viren070\/AIOStreams\/main\/\S+\.png/g,
    `https://raw.githubusercontent.com/${REPO}/main/packages/desktop/app/icons/aiostreams.png`,
  ],
  ['`AIOStreams for ', '`Jinbei Studio for '],
  ["name: 'AIOStreams'", "name: 'Jinbei Studio'"],
  ["'Viren070'", "'Jinbei Studio'"],
  ['The AIOStreams app signs in', 'Jinbei Studio signs in'],
  ['https://aiostreams.org/apps/apple', 'https://tv.jinbeistudio.com'],
  ['#6152DF', '#0A436B'],
]);
cpSync(join(root, 'jinbei'), join(root, 'Resources/tvOS/Assets.xcassets'), {
  recursive: true,
});
