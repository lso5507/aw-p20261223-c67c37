import { backup, isObject, readJson, writeJson } from './store.js'

const DEFAULTS = { selected: null, useGpu: true, searchProvider: 'direct', directAck: false, exaConsent: false }

export async function loadSettings(file) {
  const data = await readJson(file)
  if (data !== null && !isObject(data)) await backup(file)
  return { ...DEFAULTS, ...(isObject(data) ? data : {}) }
}

export const saveSettings = (file, settings) => writeJson(file, settings)
