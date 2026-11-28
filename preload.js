const { contextBridge, ipcRenderer } = require('electron');
const call = (n) => (...a) => ipcRenderer.invoke(n, ...a);
contextBridge.exposeInMainWorld('api', {
  lib: call('lib'), cfg: call('cfg'), setCfg: call('setcfg'), pickFolder: call('pickFolder'),
  playExternal: call('playExternal'), fullscreen: call('fullscreen'), openUserSeries: call('openUserSeries'),
  saveSeries: call('saveSeries'), deleteSeries: call('deleteSeries'), pickFiles: call('pickFiles'),
  scan: call('scan'), exportSeries: call('exportSeries'), importSeries: call('importSeries'), tmdb: call('tmdb'), subs: call('subs'), hasWhisper: call('hasWhisper'), genSubs: call('genSubs'),
  cancelSubs: call('cancelSubs'),
  mediathekSearch: call('mediathekSearch'), downloadMediathek: call('downloadMediathek'), cancelMediathekDownload: call('cancelMediathekDownload'),
  onSubsProgress: (callback) => {
    const listener = (_, progress) => callback(progress);
    ipcRenderer.on('subsProgress', listener);
    return () => ipcRenderer.removeListener('subsProgress', listener);
  },
  onMediathekDownloadProgress: (callback) => {
    const listener = (_, progress) => callback(progress);
    ipcRenderer.on('mediathekDownloadProgress', listener);
    return () => ipcRenderer.removeListener('mediathekDownloadProgress', listener);
  },
});
