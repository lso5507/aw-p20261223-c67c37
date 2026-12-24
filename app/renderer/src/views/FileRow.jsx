// 입력창 위의 파일 줄. 기능 확인용 최소 모양이며 v4 시안 이식 때 바꾼다.
import { secondaryButton } from './ui.js'

const ERRORS = {
  FORMAT: '읽을 수 없는 형식입니다. HWP, HWPX, PDF, DOCX, XLSX, TXT, MD, CSV를 붙여 주세요.',
  SCAN: '글자가 없는 문서입니다(스캔·그림). 글자를 선택할 수 있는 파일을 붙여 주세요.',
  ENCRYPTED: '암호가 걸린 문서입니다. 암호를 풀어 저장한 뒤 붙여 주세요.',
  TOO_BIG: '20MB보다 큰 파일은 읽지 못합니다.',
}
const BROKEN = '파일을 읽지 못했습니다. 다시 저장한 뒤 붙여 주세요.'

const line = 'flex flex-wrap items-center gap-2 text-body-sm font-body-sm text-on-surface-variant'
const name = 'min-w-0 max-w-full truncate text-on-surface'

export default function FileRow({ file: entry, needsFile, onCancelFile, onRemoveFile, onSection }) {
  const file = entry?.file
  return (
    <>
      {entry?.error && (
        <div role="alert" className={line}>
          <span className="text-tertiary">{ERRORS[entry.error] ?? BROKEN}</span>
          <button className={secondaryButton} type="button" onClick={onCancelFile}>닫기</button>
        </div>
      )}
      {entry?.reading && (
        <div role="status" className={line}>
          <span className={name}>{entry.reading} 읽는 중</span>
          <button className={secondaryButton} type="button" onClick={onCancelFile}>취소</button>
        </div>
      )}
      {file && !entry.reading && (
        <div data-file className={line}>
          <span className={name} title={file.name}>{file.name}</span>
          {file.sections === 1 ? (
            <span>전체를 읽었습니다</span>
          ) : (
            <select aria-label="읽을 구간" className="rounded-lg border-outline-variant bg-surface-container-lowest py-1 text-body-sm" value={file.section} onChange={(e) => onSection(Number(e.target.value))}>
              {Array.from({ length: file.sections }, (_, i) => (
                <option key={i} value={i + 1}>구간 {i + 1}/{file.sections}</option>
              ))}
            </select>
          )}
          <button className={secondaryButton} type="button" onClick={onRemoveFile}>빼기</button>
          {file.sections > 1 && <span className="basis-full">한 번에 한 구간만 읽습니다 ({file.section}/{file.sections} 구간). 다른 곳을 물으려면 구간을 바꾸세요.</span>}
          {file.replaced && <span className="basis-full">파일은 대화마다 하나입니다. 앞 파일 대신 이 파일을 씁니다.</span>}
        </div>
      )}
      {needsFile && (
        <div className={line}>
          <span>파일 내용은 저장하지 않습니다. 이어서 물으려면 다시 붙여 주세요.</span>
          <button className={secondaryButton} type="button" onClick={onRemoveFile}>닫기</button>
        </div>
      )}
    </>
  )
}
