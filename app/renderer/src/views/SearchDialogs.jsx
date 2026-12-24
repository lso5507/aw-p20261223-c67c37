// 검색 설정(T2)과 검색어 확인(T3). 기능 확인용 최소 모양이며 v4 시안 이식 때 바꾼다.
import { useState } from 'react'
import { PROVIDER_NAMES, PROVIDERS } from '../../../shared/search.js'
import { isSendKey } from '../../../shared/ime.js'
import Dialog from './Dialog.jsx'
import { primaryButton, secondaryButton } from './ui.js'

const note = 'text-body-sm font-body-sm text-on-surface-variant'
const INFO = {
  direct: ['직접 가져오기 · 키 없음 (기본)', '검색어는 DuckDuckGo로 나갑니다. 결과 페이지를 이 PC에서 직접 열어, 열어 본 사이트에 이 PC의 IP와 접속 기록이 남습니다. 검색이 막힐 수 있습니다.'],
  tavily: ['Tavily · 내 키 필요', '검색어와 키가 Tavily로 나갑니다.'],
  exa: ['Exa · 키 없음', '검색어가 Exa로 나갑니다.'],
  wikipedia: ['위키백과 · 키 없음', '검색어가 위키백과로 나갑니다. 상식·인물·사건에 맞고 날씨·맛집 같은 검색은 어렵습니다.'],
}

/** mode: 'enable'(처음 켜기) | 'settings' */
export function SearchDialog({ mode, search, onSaveKey, onRemoveKey, onSubmit, onClose }) {
  const [provider, setProvider] = useState(search.provider)
  const [key, setKey] = useState('')
  const [agreed, setAgreed] = useState(false)
  const consent = search.exaConsent || agreed
  const usable = (provider !== 'tavily' || search.tavilyKey) && (provider !== 'exa' || consent)
  const saveKey = async () => (await onSaveKey(key)) && setKey('')

  return (
    <Dialog labelledBy="search-title" onClose={onClose}>
      <h2 id="search-title" className="font-headline-lg text-headline-lg">검색 설정</h2>
      <p className={note}>검색을 켜면 검색어가 이 PC 밖으로 나갑니다.</p>
      <div role="radiogroup" aria-label="검색 도구" className="flex flex-col gap-3">
        {PROVIDERS.map((id) => (
          <label key={id} className="flex items-start gap-3 cursor-pointer rounded-lg border border-outline-variant p-3 has-[:checked]:border-primary">
            <input className="mt-1 text-primary" type="radio" name="provider" checked={provider === id} onChange={() => setProvider(id)} />
            <span className="flex flex-col gap-1 min-w-0">
              <span className="text-body-md font-body-md">{INFO[id][0]}</span>
              <span className={note}>{INFO[id][1]}</span>
            </span>
          </label>
        ))}
      </div>
      {provider === 'tavily' &&
        (search.tavilyKey ? (
          <div className="flex flex-col gap-2 items-start">
            <p className={note}>{search.tavilyKey === 'saved' ? '키를 이 PC에 암호화해 저장했습니다.' : '이 PC에서는 키를 안전하게 저장할 수 없습니다. 앱을 끄면 다시 넣어야 합니다.'}</p>
            <button className={secondaryButton} type="button" onClick={onRemoveKey}>키 지우기</button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className={note}>tavily.com에서 가입해 발급</p>
            <div className="flex gap-2">
              <input aria-label="Tavily 키" type="password" className="flex-1 min-w-0 rounded-lg border-outline-variant text-body-sm" value={key} onChange={(e) => setKey(e.target.value)} onKeyDown={(e) => isSendKey(e) && saveKey()} />
              <button className={secondaryButton} type="button" disabled={!key.trim()} onClick={saveKey}>키 저장</button>
            </div>
          </div>
        ))}
      {provider === 'exa' && (
        <div className="flex flex-col gap-2 items-start">
          <p className={note}>검색어가 Exa(미국 회사)에 전달되고 서비스 개선에 쓰일 수 있습니다. 한도가 공개되지 않았고 예고 없이 막힐 수 있습니다.</p>
          {consent ? <p className={note}>확인함</p> : <button className={secondaryButton} type="button" onClick={() => setAgreed(true)}>알고 Exa 쓰기</button>}
        </div>
      )}
      <div className="flex justify-end gap-2.5">
        <button className={secondaryButton} type="button" onClick={onClose}>{mode === 'enable' ? '취소' : '닫기'}</button>
        <button className={primaryButton} type="button" disabled={!usable} onClick={() => onSubmit({ provider, directAck: provider === 'direct', exaConsent: provider === 'exa' && consent })}>
          {mode === 'enable' ? '이 도구로 검색 켜기' : '저장'}
        </button>
      </div>
    </Dialog>
  )
}

export function QueryDialog({ confirm, onAnswer }) {
  const [query, setQuery] = useState(confirm.query)
  const send = () => query.trim() && onAnswer(query)
  return (
    <Dialog labelledBy="query-title" onClose={() => onAnswer(false)}>
      <h2 id="query-title" className="font-headline-lg text-headline-lg">검색어 확인</h2>
      <p className={note}>
        파일을 붙인 대화입니다. 아래 검색어만 {PROVIDER_NAMES[confirm.provider]}로 보냅니다. 파일 내용이 들어 있지 않은지 확인해 주세요.
        {confirm.provider === 'direct' && ' 결과 페이지를 열면 그 사이트에 이 PC의 IP가 남습니다.'}
      </p>
      <textarea
        aria-label="검색어"
        rows={2}
        className="rounded-lg border-outline-variant text-body-md resize-none"
        value={query}
        maxLength={200}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (!isSendKey(e)) return
          e.preventDefault()
          send()
        }}
      />
      <div className="flex flex-wrap justify-end gap-2.5">
        <button className={secondaryButton} type="button" onClick={() => onAnswer(false)}>취소</button>
        <button className={secondaryButton} type="button" onClick={() => onAnswer(null)}>검색 없이 답 받기</button>
        <button className={primaryButton} type="button" disabled={!query.trim()} onClick={send}>이 검색어 보내기</button>
      </div>
    </Dialog>
  )
}
