// 검색 설정(T2)과 검색어 확인(T3). docs/design/screens/search-settings-v4.html, search-settings-exa-v4.html, query-confirm-v4.html 이식.
// Tavily 키 입력과 설정에서 연 경우의 버튼은 시안이 없어 같은 토큰으로 만든다.
import { useState } from 'react'
import { PROVIDER_NAMES, PROVIDERS } from '../../../shared/search.js'
import { isSendKey } from '../../../shared/ime.js'
import Dialog from './Dialog.jsx'

const note = 'text-body-sm font-body-sm text-on-surface-variant'
const small = 'px-3 py-1 rounded-lg border text-body-sm font-body-sm font-medium bg-surface-container-lowest hover:bg-surface-container-low transition-colors duration-150 shrink-0'
const textButton = 'py-2 text-body-md font-body-md text-on-surface-variant hover:text-on-surface transition-colors duration-150'
const outlineButton = 'px-4 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest text-body-md font-body-md text-on-surface hover:bg-surface-container-low transition-colors duration-150'
const mainButton = 'px-4 py-2 rounded-lg bg-primary-container text-on-primary text-body-md font-body-md hover:bg-primary transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-primary-container'

const INFO = {
  direct: ['직접 가져오기 · 키 없음', '검색어는 DuckDuckGo로 나갑니다. 결과 페이지를 이 PC에서 직접 열어, 열어 본 사이트에 이 PC의 IP와 접속 기록이 남습니다. 검색이 막힐 수 있습니다.'],
  tavily: ['Tavily · 내 키 필요', '검색어와 키가 Tavily로 나갑니다.'],
  exa: ['Exa · 키 없음', '검색어가 Exa(미국 회사)로 나갑니다.'],
  wikipedia: ['위키백과 · 키 없음', '검색어가 위키백과로 나갑니다. 상식·인물·사건에 맞고 날씨·맛집 같은 검색은 어렵습니다.'],
}
const EXA_NOTICE = '검색어가 Exa(미국 회사)에 전달되고 서비스 개선에 쓰일 수 있습니다. 한도가 공개되지 않았고 예고 없이 막힐 수 있습니다.'

/** mode: 'enable'(처음 켜기) | 'settings' */
export function SearchDialog({ mode, search, onSaveKey, onRemoveKey, onSubmit, onClose }) {
  const [provider, setProvider] = useState(search.provider)
  const [key, setKey] = useState('')
  const [agreed, setAgreed] = useState(false)
  const consent = search.exaConsent || agreed
  const usable = (provider !== 'tavily' || search.tavilyKey) && (provider !== 'exa' || consent)
  const saveKey = async () => key.trim() && (await onSaveKey(key)) && setKey('')

  const extra = {
    tavily: search.tavilyKey ? (
      <div className="flex flex-col items-start gap-2">
        <p className={note}>{search.tavilyKey === 'saved' ? '키를 이 PC에 암호화해 저장했습니다.' : '이 PC에서는 키를 안전하게 저장할 수 없습니다. 앱을 끄면 다시 넣어야 합니다.'}</p>
        <button className={`${small} border-outline-variant text-on-surface`} type="button" onClick={onRemoveKey}>키 지우기</button>
      </div>
    ) : (
      <div className="flex flex-col gap-2">
        <p className={note}>tavily.com에서 가입해 발급</p>
        <div className="flex gap-2">
          <input aria-label="Tavily 키" type="password" autoComplete="off" spellCheck="false" className="flex-1 min-w-0 rounded-lg border-outline-variant px-3 py-1 text-body-sm font-body-sm" value={key} onChange={(e) => setKey(e.target.value)} onKeyDown={(e) => isSendKey(e) && saveKey()} />
          <button className={`${small} border-primary text-primary`} type="button" disabled={!key.trim()} onClick={saveKey}>키 저장</button>
        </div>
      </div>
    ),
    exa: consent ? <p className={`${note} font-medium`}>확인함</p> : <button className={`${small} border-primary text-primary`} type="button" onClick={() => setAgreed(true)}>알고 Exa 쓰기</button>,
  }

  return (
    <Dialog labelledBy="search-title" onClose={onClose} className="max-w-[90vw] gap-4" shadow="0 8px 24px rgba(24, 28, 27, 0.12)">
      <h2 id="search-title" className="font-headline-lg text-headline-lg text-on-surface">검색 설정</h2>
      <p className="font-body-md text-body-md text-on-surface-variant">검색을 켜면 검색어가 이 PC 밖으로 나갑니다.</p>
      <div role="radiogroup" aria-labelledby="search-title" className="flex flex-col gap-2.5">
        {PROVIDERS.map((id) => {
          const on = provider === id
          return (
            <label key={id} className={`flex items-start gap-3 p-3.5 rounded-lg border bg-surface-container-lowest cursor-pointer ${on ? 'border-primary' : 'border-outline-variant hover:bg-surface-container-low transition-colors duration-150'}`}>
              <input className="sr-only peer" type="radio" name="provider" value={id} checked={on} onChange={() => setProvider(id)} />
              <span aria-hidden="true" className={`mt-0.5 w-4 h-4 rounded-full shrink-0 flex items-center justify-center peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 ${on ? 'border-2 border-primary' : 'border border-outline'}`}>
                {on && <span className="w-2 h-2 rounded-full bg-primary" />}
              </span>
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-body-md text-body-md text-on-surface font-medium">{INFO[id][0]}</span>
                  {id === 'direct' && <span className="px-2 py-0.5 rounded bg-secondary-container text-on-secondary-container text-body-sm font-body-sm font-medium">기본</span>}
                </div>
                <p className={note}>{id === 'exa' && on ? EXA_NOTICE : INFO[id][1]}</p>
                {on && extra[id] && <div className="pt-1">{extra[id]}</div>}
              </div>
            </label>
          )
        })}
      </div>
      <div className="flex justify-end items-center gap-2 pt-2">
        <button className={`px-3 ${textButton}`} type="button" onClick={onClose}>{mode === 'enable' ? '취소' : '닫기'}</button>
        <button className={mainButton} type="button" disabled={!usable} onClick={() => onSubmit({ provider, directAck: provider === 'direct', exaConsent: provider === 'exa' && consent })}>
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
    <Dialog labelledBy="query-title" onClose={() => onAnswer(false)} className="max-w-full gap-5" shadow="0 12px 28px -4px rgba(24, 28, 27, 0.12)">
      <div className="flex flex-col gap-2">
        <h2 id="query-title" className="font-headline-lg text-headline-lg text-on-surface">검색어 확인</h2>
        <p className="text-body-md font-body-md text-on-surface-variant">파일을 붙인 대화입니다. 아래 검색어만 {PROVIDER_NAMES[confirm.provider]}로 보냅니다. 파일 내용이 들어 있지 않은지 확인해 주세요.</p>
        {confirm.provider === 'direct' && <p className={note}>결과 페이지를 열면 그 사이트에 이 PC의 IP가 남습니다.</p>}
      </div>
      {/* 한 줄일 때는 시안의 입력칸 모양이고, 길면 보내기 전에 전부 보이게 늘어난다. */}
      <textarea
        aria-label="검색어"
        rows={1}
        style={{ fieldSizing: 'content' }}
        className="w-full shrink-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-2.5 text-body-md font-body-md text-on-surface focus:outline-none focus:border-primary-container resize-none anywhere"
        value={query}
        maxLength={200}
        onChange={(e) => setQuery(e.target.value.replace(/\n/g, ' '))}
        onKeyDown={(e) => {
          if (!isSendKey(e)) return
          e.preventDefault()
          send()
        }}
      />
      <div className="flex flex-wrap justify-between items-center gap-2 pt-1">
        <button className={`px-2 ${textButton}`} type="button" onClick={() => onAnswer(false)}>취소</button>
        <div className="flex flex-wrap items-center gap-2.5">
          <button className={outlineButton} type="button" onClick={() => onAnswer(null)}>검색 없이 답 받기</button>
          <button className={mainButton} type="button" disabled={!query.trim()} onClick={send}>이 검색어 보내기</button>
        </div>
      </div>
    </Dialog>
  )
}
