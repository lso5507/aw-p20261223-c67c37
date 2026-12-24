// 시안(docs/design/screens/*.html)의 예시 데이터를 실제 화면 컴포넌트에 넣어 그린다. ?screen=<시안 이름>
import { createRoot } from 'react-dom/client'
import '../styles.css'
import AddModelDialog from '../views/AddModelDialog.jsx'
import ChatView from '../views/ChatView.jsx'
import ModelsView from '../views/ModelsView.jsx'
import ResultsView from '../views/ResultsView.jsx'
import { QueryDialog, SearchDialog } from '../views/SearchDialogs.jsx'

const none = () => {}

const model = ([key, name, source, size, memRecommended, fit, license, note]) => ({ key, name, source, size: size * 1e9, memRecommended, fit, license, note })
const models = [
  ['e4b', 'Gemma 4 E4B', 'Google 공식', 5.15, 16, 'ok', 'Apache-2.0', '답이 긴 편이고 맞춤법이 틀릴 때가 있음'],
  ['e2b', 'Gemma 4 E2B', 'Google 공식', 3.35, 8, 'ok', 'Apache-2.0', '빠른 대신 설명이 빠질 수 있음'],
  ['12b', 'Gemma 4 12B', 'Google 공식', 6.98, 24, 'tight', 'Apache-2.0', '시험에서 답이 가장 고름. 느림'],
  ['26b', 'Gemma 4 26B-A4B', 'Google 공식', 14.44, 32, 'short', 'Apache-2.0', '한국어 직접 시험 안 함'],
  ['q2', 'Qwen3.5 2B', 'Unsloth 변환', 1.28, 8, 'ok', 'Apache-2.0', '한국어 직접 시험 안 함'],
  ['q4', 'Qwen3.5 4B', 'Unsloth 변환', 2.74, 16, 'ok', 'Apache-2.0', '중국어·일본어 글자가 자주 섞임(8개 중 3개)'],
  ['q9', 'Qwen3.5 9B', 'Unsloth 변환', 5.68, 16, 'ok', 'Apache-2.0', '중국어가 가끔 섞임(8개 중 1개)'],
  ['midm', 'Midm 2.0 Mini', 'mykor 변환', 1.43, 8, 'ok', 'MIT', '문장은 자연스러우나 지식이 약함'],
].map(model)

const modelsScreen = <ModelsView memoryGB={16} models={models} recommended="e4b" picked="e4b" onPick={none} onAddRepo={none} onImportFile={none} />

const conversations = ['주말 저녁 메뉴 고민', '메일 정중하게 고치기', '맞춤법 물어보기'].map((title, id) => ({ id, title }))
const chat = {
  modelName: 'Gemma 4 E4B',
  engine: { status: 'ready' },
  ready: true,
  draft: '',
  onDraft: none,
  onResults: none,
  onGrade: none,
  conversations,
  showChips: true,
}
const messages = [
  { id: 1, role: 'user', content: '이번 주말에 친구 둘이 놀러 오는데 뭐 해 먹으면 좋을까?' },
  { id: 2, role: 'assistant', status: 'done', firstMs: 1800, tps: 16, grade: 'good', content: '셋이면 밀푀유나베가 편해요. 배추와 소고기를 겹쳐 담아 끓이기만 하면 되고, 마지막에 칼국수를 넣으면 든든합니다.' },
  { id: 3, role: 'user', content: '친구 한 명이 고기를 못 먹어.' },
  // 줄 끝의 \는 마크다운의 줄바꿈, \-는 목록이 아닌 붙임표다.
  { id: 4, role: 'assistant', status: 'done', firstMs: 2100, tps: 15, grade: 'bad', content: '그러면 버섯과 두부로 바꿔 보세요.\\\n\\- 느타리, 표고, 팽이버섯\\\n\\- 부침용 두부\\\n\\- 다시마 국물\\\n고기를 먹는 사람은 소고기를 따로 접시에 내면 됩니다.' },
]

// v4 도구 화면(chat-v4, chat-blocked-v4, search-settings*-v4, query-confirm-v4)의 예시 상태.
const tools = {
  ...chat,
  activeId: 0,
  grades: { good: 12, bad: 3 },
  speed: { tps: 16, firstMs: 1900 },
  file: { file: { name: '보고서.hwp', section: 1, sections: 5 } },
  search: { on: true, provider: 'direct' },
  onPickFile: none,
  onToggleSearch: none,
  onSkipUrls: none,
  onProblem: none,
}
const source = (title, url, body = false) => ({ title, url, body })
const searched = [
  { id: 1, role: 'user', content: '이 보고서에 적힌 최저임금 전망이 지금 확정된 금액과 맞아?' },
  {
    id: 2,
    role: 'assistant',
    status: 'done',
    firstMs: 3400,
    tps: 15,
    content: '보고서 앞부분에는 2027년 최저임금이 전망치로 적혀 있습니다. 검색 결과에는 이미 결정·고시된 금액을 다룬 글이 있어, 보고서의 전망치를 그 금액으로 바꿔 적는 것이 좋습니다. 정확한 금액은 아래 첫 번째 출처에서 확인해 주세요.',
    record: {
      search: { provider: 'direct', query: '2027년 최저임금', count: 5 },
      file: { name: '보고서.hwp', section: 1, sections: 5 },
      sources: [
        source('2027년 적용 최저임금 고시', 'https://www.example.go.kr/notice/2027-minimum-wage', true),
        source('최저임금위원회 심의 결과 안내', 'https://www.example.or.kr/board/view?id=20270801', true),
        source('내년 최저임금 확정, 무엇이 달라지나', 'https://news.example.com/economy/2027-wage-decision'),
        source('최저임금 월 환산액 계산 방법', 'https://blog.example.net/labor/monthly-wage-guide'),
        source('네이버 블로그 글: 2027년 최저임금 정리', 'https://blog.example.com/naver/2027-wage'),
      ],
    },
  },
]
const toolChat = <ChatView {...tools} messages={searched} />
const address = 'https://www.example.com/wage-2027'
const blocked = [
  { id: 1, role: 'user', content: `${address} 이 글이랑 지금 확정 금액을 비교해 줘` },
  { id: 2, role: 'assistant', status: 'failed', problem: { kind: 'search', code: 'BLOCKED' }, content: '' },
]
const settings = (provider) => (
  <>
    {toolChat}
    <SearchDialog mode="enable" search={{ provider, exaConsent: false, tavilyKey: null }} onSaveKey={none} onRemoveKey={none} onSubmit={none} onClose={none} />
  </>
)

const row = (name, asked, extra = {}) => ({ name, asked, good: 0, bad: 0, ...extra })

const SCREENS = {
  download: modelsScreen,
  'add-model': (
    <>
      {modelsScreen}
      <AddModelDialog
        repo="Qwen/Qwen3-4B-GGUF"
        onRepo={none}
        onFind={none}
        onPick={none}
        onCancel={none}
        picked="Qwen3-4B-Q4_K_M.gguf"
        files={[['Q4_K_M', 2.5], ['Q5_K_M', 2.89], ['Q8_0', 4.28]].map(([q, size]) => ({ name: `Qwen3-4B-${q}.gguf`, size: size * 1e9 }))}
      />
    </>
  ),
  chat: <ChatView {...chat} messages={messages} activeId={0} grades={{ good: 12, bad: 3 }} speed={{ tps: 16, firstMs: 1900 }} />,
  'chat-empty': <ChatView {...chat} messages={[]} grades={{ good: 0, bad: 0 }} search={{ on: false, provider: 'direct' }} onPickFile={none} onToggleSearch={none} />,
  'chat-v4': toolChat,
  'chat-blocked-v4': <ChatView {...tools} messages={blocked} draft={`${address} 이 글도 같이 읽어 줘`} />,
  'search-settings-v4': settings('direct'),
  'search-settings-exa-v4': settings('exa'),
  'query-confirm-v4': (
    <>
      {toolChat}
      <QueryDialog confirm={{ query: '2027년 최저임금', provider: 'direct' }} onAnswer={none} />
    </>
  ),
  results: (
    <ResultsView
      asked={15}
      rows={[
        row('Gemma 4 E4B · 기본', 15, { good: 12, bad: 3, firstMs: 1900, tps: 16 }),
        row('Gemma 4 E2B · 가벼움', 0),
        row('Gemma 4 12B · 더 좋은 답', 0),
      ]}
    />
  ),
}

// 시안이 없는 상태. node scripts/compare-design.mjs --states 가 캡처한다.
const asked = searched[0]
const progress = (value) => [asked, { id: 2, role: 'assistant', status: 'writing', content: '', progress: { since: Date.now() - 12000, ...value } }]
const failed = (kind, code) => [asked, { id: 2, role: 'assistant', status: 'failed', content: '', problem: { kind, code } }]
const bottom = (el) => el && (el.scrollTop = el.scrollHeight)
const state = (props) => <ChatView {...tools} scrollRef={bottom} messages={searched} file={undefined} {...props} />
const settingsState = (provider, more) => (
  <>
    {state({})}
    <SearchDialog mode="settings" search={{ provider, exaConsent: false, tavilyKey: null, ...more }} onSaveKey={none} onRemoveKey={none} onSubmit={none} onClose={none} />
  </>
)
const longName = '2027년도 상반기 사무실 이전 견적 비교 및 최저임금 반영 검토 보고서_최종_수정본(3).hwpx'
const longUrl = `https://www.example.com/board/articles/2027/minimum-wage/${'detail-'.repeat(12)}view?id=20270801`
const STATES = {
  'state-tavily-key': settingsState('tavily'),
  'state-tavily-saved': settingsState('tavily', { tavilyKey: 'saved' }),
  'state-tavily-memory': settingsState('tavily', { tavilyKey: 'memory' }),
  'state-preparing': state({ messages: [], pending: asked.content, preparing: true, writing: false }),
  'state-searching': state({ messages: progress({ stage: 'search', query: '2027년 최저임금' }), writing: true }),
  'state-pages': state({ messages: progress({ stage: 'pages', pages: 2 }), writing: true }),
  'state-generate': state({ messages: progress({ stage: 'generate' }), writing: true }),
  'state-blocked': state({ messages: failed('search', 'BLOCKED') }),
  'state-limit': state({ messages: failed('search', 'LIMIT') }),
  'state-url-read': state({ messages: failed('url', 'READ') }),
  'state-file-reading': state({ file: { reading: longName }, onCancelFile: none }),
  'state-file-long': state({ file: { file: { name: longName, section: 3, sections: 12, replaced: true } } }),
  'state-file-whole': state({ file: { file: { name: '견적 메모.txt', section: 1, sections: 1 } } }),
  'state-file-error': state({ file: { error: 'SCAN', file: { name: '보고서.hwp', section: 1, sections: 5 } } }),
  'state-needs-file': state({ needsFile: true }),
  'state-urls': state({ file: { file: { name: longName, section: 1, sections: 5 } }, draft: `${longUrl} https://www.example.com/a https://www.example.com/b 비교해 줘` }),
}

createRoot(document.getElementById('root')).render({ ...SCREENS, ...STATES }[new URLSearchParams(location.search).get('screen')] ?? <p>?screen={Object.keys({ ...SCREENS, ...STATES }).join(' | ')}</p>)
