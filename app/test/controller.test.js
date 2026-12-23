import assert from 'node:assert/strict'
import { mkdir, mkdtemp, open, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { findModel } from '../shared/catalog.js'
import { Controller } from '../main/controller.js'

async function setup(t, start) {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), '상태 '))
  t.after(() => rm(dataDir, { recursive: true, force: true }))
  const model = findModel('gemma4-e2b')
  await mkdir(path.join(dataDir, 'models', model.key), { recursive: true })
  const file = await open(path.join(dataDir, 'models', model.key, model.file), 'w')
  await file.truncate(model.size) // 크기만 맞춘 빈 파일
  await file.close()
  const controller = new Controller({ dataDir, memoryGB: 8, llama: { start }, emitState() {}, emitChat() {} })
  await controller.init()
  return controller
}

test('GPU로 열지 못하면 CPU로 다시 열고 알린다', async (t) => {
  const tried = []
  const controller = await setup(t, async ({ gpu }) => {
    tried.push(gpu)
    if (gpu) throw new Error('vk fail')
    return { port: 1, apiKey: 'k', device: { gpu: false, label: 'CPU' }, loadMs: 10 }
  })
  await controller.open('gemma4-e2b')
  assert.deepEqual(tried, [true, false])
  assert.equal(controller.state().engine.status, 'ready')
  assert.equal(controller.state().engine.fellBack, true)
  assert.equal(controller.state().selected, 'gemma4-e2b')
})

test('CPU로도 열지 못하면 열기 실패', async (t) => {
  const controller = await setup(t, async () => {
    throw new Error('bad model')
  })
  await controller.open('gemma4-e2b')
  assert.equal(controller.state().engine.status, 'error')
})
