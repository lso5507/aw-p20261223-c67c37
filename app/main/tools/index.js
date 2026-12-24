// 도구 등록부. 도구는 {id, prepare(입력, 신호) -> {block, record}|null}이며, 더할 때는 여기에 하나를 넣는다.
// 언제 쓸지는 앱(이용자 조작)이 정하고, 모델에게는 도구 정의를 넘기지 않는다.
import { fileTool } from './file.js'
import { webTool } from './web.js'

export const TOOLS = [fileTool, webTool]

export async function prepareTools(input, signal) {
  const blocks = []
  let record
  for (const tool of TOOLS) {
    const result = await tool.prepare(input, signal)
    if (!result) continue
    blocks.push(result.block)
    record = { ...record, ...result.record }
  }
  return { blocks, record }
}
