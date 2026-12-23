import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

const DEFAULTS = { selected: null, useGpu: true }

export async function loadSettings(file) {
  try {
    return { ...DEFAULTS, ...JSON.parse(await readFile(file, 'utf8')) }
  } catch {
    return { ...DEFAULTS }
  }
}

export async function saveSettings(file, settings) {
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(`${file}.tmp`, JSON.stringify(settings, null, 2))
  await rename(`${file}.tmp`, file)
}
