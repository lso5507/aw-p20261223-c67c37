const { contextBridge, ipcRenderer } = require('electron')

const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args)
const listen = (channel) => (callback) => {
  const handler = (_event, payload) => callback(payload)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

contextBridge.exposeInMainWorld('app', {
  getState: call('state'),
  download: call('download'),
  pause: call('pause'),
  cancel: call('cancel'),
  open: call('open'),
  setGpu: call('gpu'),
  send: call('send'),
  retry: call('retry'),
  grade: call('grade'),
  getHistory: call('history'),
  rescan: call('rescan'),
  remove: call('remove'),
  findFiles: call('find-files'),
  addModel: call('add-model'),
  importFile: call('import-file'),
  saveResults: call('save-results'),
  stop: call('stop'),
  copyDiagnostics: call('diagnostics'),
  openDataFolder: call('open-data'),
  onState: listen('state'),
  onChat: listen('chat'),
})
