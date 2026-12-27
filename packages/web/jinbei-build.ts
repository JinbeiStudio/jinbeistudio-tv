import { readFileSync } from 'node:fs';

const LOGO = './branding/logo.png';

/** The page that shows before any server is connected carries Jinbei Studio's own logo. */
export const jinbeiIcon = (icon: { from: string; to: string }) =>
  icon.to === 'logo.png' ? { ...icon, from: LOGO } : icon;

/** Under a new name, since the app keeps a saved copy of each image by its address. */
export const JINBEI_LOGO = { from: LOGO, to: 'jinbei-logo.png' };

const { version } = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8')
) as { version: string };

export const jinbeiDefine = {
  // The Jinbei Studio release this build is for, set by its release workflow.
  __JINBEI_VERSION__: JSON.stringify(process.env.JINBEI_VERSION ?? ''),
  // The AIOStreams release this code is merged up to: the repository's own version.
  __AIOSTREAMS_VERSION__: JSON.stringify(version),
};
