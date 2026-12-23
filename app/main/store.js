// PC에 남기는 JSON 파일. 임시 파일에 쓰고 이름을 바꿔 중간에 꺼져도 깨지지 않게 하고, 쓰기는 차례대로 한다.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

/** 파일이 없으면 null. 읽을 수 없게 깨졌으면 덮어쓰지 않도록 `.bak`으로 옮긴다. */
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
    await rename(file, `${file}.bak`)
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
