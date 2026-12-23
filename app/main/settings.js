import { readJson, writeJson } from './store.js'

const DEFAULTS = { selected: null, useGpu: true }

export const loadSettings = async (file) => ({ ...DEFAULTS, ...(await readJson(file)) })

export const saveSettings = (file, settings) => writeJson(file, settings)
