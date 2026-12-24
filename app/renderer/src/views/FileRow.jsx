// 입력창 위의 파일 줄. docs/design/screens/chat-v4.html 이식. 읽는 중·오류·다시 켬은 같은 모양을 쓴다.
import { ExpandIcon, FileIcon } from './icons.jsx'
import { boxClass, quietButton } from './ui.js'

const ERRORS = {
  FORMAT: '읽을 수 없는 형식입니다. HWP, HWPX, PDF, DOCX, XLSX, TXT, MD, CSV를 붙여 주세요.',
  SCAN: '글자가 없는 문서입니다(스캔·그림). 글자를 선택할 수 있는 파일을 붙여 주세요.',
  ENCRYPTED: '암호가 걸린 문서입니다. 암호를 풀어 저장한 뒤 붙여 주세요.',
  TOO_BIG: '20MB보다 큰 파일은 읽지 못합니다.',
}
const BROKEN = '파일을 읽지 못했습니다. 다시 저장한 뒤 붙여 주세요.'

export default function FileRow({ file: entry, needsFile, onCancelFile, onRemoveFile, onSection }) {
  const file = entry?.file
  return (
    <>
      {entry?.error && (
        <Row role="alert" action={<button className={quietButton} type="button" onClick={onCancelFile}>닫기</button>}>
          <span className="text-tertiary">{ERRORS[entry.error] ?? BROKEN}</span>
        </Row>
      )}
      {entry?.reading && (
        <Row role="status" action={<button className={quietButton} type="button" onClick={onCancelFile}>취소</button>}>
          <FileName name={entry.reading} />
          <span>읽는 중</span>
        </Row>
      )}
      {file && !entry.reading && (
        <Row
          data-file
          action={
            <>
              {file.sections > 1 && <SectionPicker file={file} onSection={onSection} />}
              <button className={quietButton} type="button" onClick={onRemoveFile}>빼기</button>
            </>
          }
        >
          <FileName name={file.name} />
          <span>{sectionText(file)}</span>
          {file.replaced && <span className="basis-full">파일은 대화마다 하나입니다. 앞 파일 대신 이 파일을 씁니다.</span>}
        </Row>
      )}
      {needsFile && (
        <Row action={<button className={quietButton} type="button" onClick={onRemoveFile}>닫기</button>}>
          <span>파일 내용은 저장하지 않습니다. 이어서 물으려면 다시 붙여 주세요.</span>
        </Row>
      )}
    </>
  )
}

function sectionText({ section, sections }) {
  if (sections === 1) return '전체를 읽었습니다'
  const read = section === 1 ? `앞부분만 읽었습니다 (1/${sections} 구간).` : `${section}/${sections} 구간만 읽었습니다.`
  return `${read} 다른 곳을 물으려면 구간을 바꾸세요.`
}

function Row({ children, action, ...rest }) {
  return (
    <div {...rest} className={`${boxClass} gap-3`}>
      <div className="flex items-start gap-2 min-w-0">
        <FileIcon className="text-on-surface-variant mt-0.5" />
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-1.5 text-body-sm font-body-sm text-on-surface-variant">{children}</div>
      </div>
      <div className="flex items-center gap-2 shrink-0">{action}</div>
    </div>
  )
}

// 긴 파일 이름은 가운데를 줄여 끝의 번호와 확장자를 남긴다.
function FileName({ name }) {
  const cut = name.length > 24 ? name.length - 10 : 0
  return (
    <span className="font-medium text-on-surface flex min-w-0 max-w-full" title={name}>
      {cut ? (
        <>
          <span className="truncate">{name.slice(0, cut)}</span>
          <span className="shrink-0 whitespace-pre">{name.slice(cut)}</span>
        </>
      ) : (
        <span className="anywhere">{name}</span>
      )}
    </span>
  )
}

// 시안의 버튼 모양 위에 투명한 목록을 얹는다. 누르면 구간 번호 목록이 열리고 키보드로도 고른다.
function SectionPicker({ file, onSection }) {
  return (
    <span className="relative px-2.5 py-1 rounded-lg border border-outline-variant bg-surface-container-lowest text-body-sm font-body-sm text-on-surface flex items-center gap-1 hover:bg-surface-container-low transition-colors duration-150 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary-container">
      <span aria-hidden="true">구간 {file.section}/{file.sections}</span>
      <ExpandIcon />
      <select aria-label="읽을 구간" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-body-sm" value={file.section} onChange={(e) => onSection(Number(e.target.value))}>
        {Array.from({ length: file.sections }, (_, i) => (
          <option key={i} value={i + 1}>구간 {i + 1}/{file.sections}</option>
        ))}
      </select>
    </span>
  )
}
