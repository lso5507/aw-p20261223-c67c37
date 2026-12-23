// 시안(docs/design/screens/*.html)의 예시 데이터를 실제 화면 컴포넌트에 넣어 그린다. ?screen=<시안 이름>
import { createRoot } from 'react-dom/client'
import '../styles.css'
import AddModelDialog from '../views/AddModelDialog.jsx'
import ChatView from '../views/ChatView.jsx'
import ModelsView from '../views/ModelsView.jsx'
import ResultsView from '../views/ResultsView.jsx'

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
  'chat-empty': <ChatView {...chat} messages={[]} grades={{ good: 0, bad: 0 }} />,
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

createRoot(document.getElementById('root')).render(SCREENS[new URLSearchParams(location.search).get('screen')] ?? <p>?screen={Object.keys(SCREENS).join(' | ')}</p>)
