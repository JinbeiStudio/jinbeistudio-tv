/* eslint-disable lingui/no-unlocalized-strings -- the tvOS style's words go through tr() (./i18n), which this rule doesn't know */
import { tr } from './i18n';

export const JINBEI_REPO = 'https://github.com/JinbeiStudio/jinbeistudio-tv';
/** Every device's file and install steps. */
export const JINBEI_SITE = 'https://tv.jinbeistudio.com';

export const jinbeiLink = () => ({
  name: tr('Website'),
  help: tr('Downloads and install guides for every device.'),
  url: JINBEI_SITE,
});

export const jinbeiCredit = () => ({
  name: 'AIOStreams',
  help: tr('The server and the apps this one is a fork of.'),
  url: 'https://github.com/Viren070/AIOStreams',
});

/** This app's own release, then the AIOStreams release its code is built on. */
export const jinbeiVersions = (): [string, string][] => [
  ...(__JINBEI_VERSION__
    ? ([['Jinbei Studio', __JINBEI_VERSION__]] as [string, string][])
    : []),
  ['AIOStreams', __AIOSTREAMS_VERSION__],
];
