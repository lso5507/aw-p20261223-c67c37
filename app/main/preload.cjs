const { contextBridge, ipcRenderer, webUtils } = require('electron')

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
  setSearch: call('set-search'),
  configureSearch: call('search-config'),
  setSearchKey: call('search-key'),
  removeSearchKey: call('search-key-remove'),
  confirmQuery: call('confirm-query'),
  openSource: call('open-source'),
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
  pickFile: call('pick-file'),
  // 끌어다 놓은 파일의 경로는 화면 코드에 주지 않고 바로 메인에 넘긴다.
  attachDropped: (conversationId, file) => {
    const filePath = webUtils.getPathForFile(file)
    if (filePath) return ipcRenderer.invoke('attach-path', conversationId, filePath)
  },
  cancelAttach: call('cancel-attach'),
  detach: call('detach'),
  setSection: call('section'),
  onState: listen('state'),
  onChat: listen('chat'),
})
