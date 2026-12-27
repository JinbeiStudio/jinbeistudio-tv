// jinbei.mjs <version>: turns this folder into Jinbei Studio's LG app before build.mjs packs it.
// JINBEI_SERVER, if set, is the server it opens on, so nobody types an address with a remote.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const ours = `${root}../smart-tv/webos/`;
const edit = (path, change) => {
  const json = JSON.parse(readFileSync(path, 'utf8'));
  writeFileSync(path, `${JSON.stringify({ ...json, ...change }, null, 2)}\n`);
};

const version = process.argv[2];
if (!version) throw new Error('Give the version');
const { id, title } = JSON.parse(readFileSync(`${ours}appinfo.json`, 'utf8'));
for (const name of ['jinbei-icon.png', 'jinbei-largeIcon.png', 'splash.png'])
  copyFileSync(ours + name, `${root}app/${name}`);
// The old browser app's id, so it updates in place.
edit(`${root}app/appinfo.json`, {
  id,
  title,
  vendor: 'Jinbei Studio',
  icon: 'jinbei-icon.png',
  largeIcon: 'jinbei-largeIcon.png',
  iconColor: '#08214f',
  bgColor: '#020818',
  splashBackground: 'splash.png',
});
edit(`${root}package.json`, { version });

const base = process.env.JINBEI_SERVER;
if (base) {
  const start = `${root}app/start.js`;
  const servers = JSON.stringify([
    { base, name: title, logo: null, lastUsed: 0 },
  ]);
  writeFileSync(
    start,
    `if (!localStorage.getItem('aiostreams-web-servers')) {
  localStorage.setItem('aiostreams-web-servers', ${JSON.stringify(servers)});
  localStorage.setItem('aiostreams-web-server', ${JSON.stringify(JSON.stringify(base))});
}
${readFileSync(start, 'utf8')}`
  );
}
