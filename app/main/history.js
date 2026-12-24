// 대화와 채점. PC의 history.json 하나에 둔다.
import { randomUUID } from 'node:crypto'
import { isObject, readList, writeJson } from './store.js'

const TITLE_LIMIT = 40

const isMessage = (m) => isObject(m) && typeof m.id === 'string' && typeof m.content === 'string' && ['user', 'assistant'].includes(m.role)
const isConversation = (c) =>
  isObject(c) && typeof c.id === 'string' && typeof c.title === 'string' && Array.isArray(c.messages) && c.messages.every(isMessage)

export class History {
  constructor(file) {
    this.file = file
    this.conversations = []
  }

  async load() {
    this.conversations = await readList(this.file, 'conversations', isConversation)
    // 답을 쓰던 중에 앱이 꺼진 것은 끝까지 받지 못한 답이다.
    for (const c of this.conversations) {
      for (const m of c.messages) if (m.status === 'writing') m.status = 'error'
    }
  }

  save() {
    return writeJson(this.file, { conversations: this.conversations })
  }

  find(id) {
    return this.conversations.find((c) => c.id === id)
  }

  /** 새 대화는 첫 질문이 생길 때 만든다. 최근 것이 앞에 온다. */
  create(question) {
    const line = question.replace(/\s+/g, ' ')
    const title = line.length > TITLE_LIMIT ? `${line.slice(0, TITLE_LIMIT)}…` : line
    const conversation = { id: randomUUID(), title, createdAt: Date.now(), messages: [] }
    this.conversations.unshift(conversation)
    return conversation
  }
}

/** 모델에 보낼 앞 대화. 답을 못 받은 질문은 답과 함께 빼서 질문과 답이 번갈아 가게 한다. */
export function contextFor(messages) {
  const sent = []
  for (const m of messages) {
    if (m.role === 'user') sent.push({ role: 'user', content: m.content })
    else if (m.content && m.status !== 'error') sent.push({ role: 'assistant', content: m.content })
    else if (sent.at(-1)?.role === 'user') sent.pop()
  }
  return sent
}
