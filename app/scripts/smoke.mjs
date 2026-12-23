// 패키지 안의 llama-server가 한글 폴더의 모델로 한글 답을 하는지 확인한다 (인수 조건 I2).
// 사용: node scripts/smoke.mjs --server <llama-server 경로> --models <모델을 둘 폴더> [--model gemma4-e2b] [--as 파일명] [--gpu]
import { link, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { findModel } from '../shared/catalog.js'
import { streamChat } from '../main/chat.js'
import { downloadFile } from '../main/download.js'
import { LlamaServer } from '../main/llama.js'
import { judgeKorean } from './judge.mjs'

const { values } = parseArgs({
  options: {
    server: { type: 'string' },
    models: { type: 'string' },
    model: { type: 'string', default: 'gemma4-e2b' },
    as: { type: 'string' },
    gpu: { type: 'boolean', default: false },
  },
})
const model = findModel(values.model)
const dir = path.resolve(values.models)
let file = model.file
await mkdir(dir, { recursive: true })
let shown = 0
await downloadFile({
  url: model.url,
  dest: path.join(dir, file),
  size: model.size,
  sha256: model.sha256,
  onProgress: ({ phase, received, total }) => {
    const step = Math.floor((received / total) * 10)
    if (phase === 'verifying') console.log('파일 확인 중')
    else if (step > shown) console.log(`내려받기 ${(shown = step) * 10}%`)
  },
})
if (values.as) {
  await link(path.join(dir, file), path.join(dir, values.as))
  file = values.as
}

const llama = new LlamaServer({ binPath: path.resolve(values.server) })
try {
  const server = await llama.start({ modelDir: dir, modelFile: file, gpu: values.gpu })
  console.log(`열림: ${(server.loadMs / 1000).toFixed(1)}초, 장치 ${server.device.label}`)
  const answer = await streamChat({
    port: server.port,
    apiKey: server.apiKey,
    messages: [{ role: 'user', content: '비 오는 주말에 집에서 할 만한 일을 두 가지만 알려 줘.' }],
  })
  console.log(answer.text)
  console.log(`첫 글자 ${(answer.firstMs / 1000).toFixed(1)}초, ${answer.tps?.toFixed(1)}토큰/초`)
  const problem = judgeKorean(answer.text)
  if (problem) throw new Error(problem)
  console.log('통과')
} catch (error) {
  console.error(llama.log.slice(-40).join('\n'))
  throw error
} finally {
  await llama.stop()
}
