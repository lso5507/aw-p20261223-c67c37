// PC에 남기는 JSON 파일. 임시 파일에 쓰고 이름을 바꿔 중간에 꺼져도 깨지지 않게 하고, 쓰기는 차례대로 한다.
import { constants, copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

/** `.bak`을 남긴다. 앞선 백업은 덮어쓰지 않는다. */
export async function backup(file) {
  try {
    await copyFile(file, `${file}.bak`, constants.COPYFILE_EXCL)
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    await copyFile(file, `${file}.${Date.now()}.bak`)
  }
}

export const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

/** `{ [key]: [...] }` 모양의 파일을 읽는다. 모양이 틀렸거나 틀린 항목이 있으면 원본을 백업하고 쓸 수 있는 것만 돌려준다. */
export async function readList(file, key, isValid) {
  const data = await readJson(file)
  if (data === null) return []
  const list = Array.isArray(data[key]) ? data[key] : null
  const good = list?.filter(isValid) ?? []
  if (!list || good.length !== list.length) await backup(file)
  return good
}

/** 파일이 없으면 null. 읽을 수 없게 깨졌으면 덮어쓰지 않도록 백업하고 null. */
export async function readJson(file) {
  let text
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
  try {
    return JSON.parse(text)
  } catch {
    await backup(file)
    return null
  }
}

const queues = new Map()

export function writeJson(file, value) {
  const text = JSON.stringify(value, null, 2)
  const next = (queues.get(file) ?? Promise.resolve())
    .catch(() => {})
    .then(async () => {
      await mkdir(path.dirname(file), { recursive: true })
      await writeFile(`${file}.tmp`, text)
      await rename(`${file}.tmp`, file)
    })
  queues.set(file, next)
  return next
}

export const flushWrites = () => Promise.allSettled([...queues.values()])
