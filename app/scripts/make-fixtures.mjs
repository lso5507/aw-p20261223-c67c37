// 추출 검사용 작은 문서를 만든다(직접 만든 내용만 담는다). 결과는 test/fixtures에 커밋해 둔다.
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import iconv from 'iconv-lite'
import JSZip from 'jszip'
import { hwpxToHwp, markdownToHwpx } from 'kordoc'

const dir = path.join(import.meta.dirname, '..', 'test', 'fixtures')
const save = (name, data) => writeFile(path.join(dir, name), data)
const body = '말동무 추출 확인. 회의는 화요일 오후 세 시입니다.'

const hwpx = Buffer.from(await markdownToHwpx(`# 확인 문서\n\n${body}`))
await save('한글 문서.hwpx', hwpx)
// HWP 저장에만 필요한 패키지라 의존성에 넣지 않는다: npm install --no-save @rhwp/core
try {
  const hwp = await hwpxToHwp(hwpx)
  await save('한글 문서.hwp', Buffer.from(hwp.buffer ?? hwp.data ?? hwp))
} catch (error) {
  console.warn(`HWP는 만들지 않았습니다: ${error.message}`)
}

const zip = async (files) => {
  const archive = new JSZip()
  for (const [name, content] of Object.entries(files)) archive.file(name, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${content}`, { date: new Date(0) })
  return archive.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}
const types = (...parts) =>
  `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${parts.map(([p, t]) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.${t}+xml"/>`).join('')}</Types>`
const rels = (...items) =>
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`).join('')}</Relationships>`

await save('한글 문서.docx', await zip({
  '[Content_Types].xml': types(['/word/document.xml', 'wordprocessingml.document.main']),
  '_rels/.rels': rels(['officeDocument', 'word/document.xml']),
  'word/document.xml': `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${body}</w:t></w:r></w:p></w:body></w:document>`,
}))

await save('한글 표.xlsx', await zip({
  '[Content_Types].xml': types(['/xl/workbook.xml', 'spreadsheetml.sheet.main'], ['/xl/worksheets/sheet1.xml', 'spreadsheetml.worksheet']),
  '_rels/.rels': rels(['officeDocument', 'xl/workbook.xml']),
  'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="일정" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': rels(['worksheet', 'worksheets/sheet1.xml']),
  'xl/worksheets/sheet1.xml': `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>말동무 추출 확인</t></is></c><c r="B1" t="inlineStr"><is><t>화요일</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>회의</t></is></c><c r="B2"><v>3</v></c></row></sheetData></worksheet>`,
}))

// 글꼴을 담지 않은 최소 PDF. ToUnicode 표로 글자를 되찾는다. draw가 비면 글 없는(스캔) 문서가 된다.
function pdf(text) {
  const hex = [...text].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('')
  const draw = text ? `BT /F1 12 Tf 50 750 Td <${hex}> Tj ET` : '0 0 100 100 re f'
  const chars = [...new Set(text)].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0'))
  const cmap = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /U def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange ${chars.length} beginbfchar ${chars.map((h) => `<${h}> <${h}>`).join(' ')} endbfchar endcmap CMapName currentdict /CMap defineresource pop end end`
  const stream = (s) => `<< /Length ${s.length} >>\nstream\n${s}\nendstream`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type0 /BaseFont /Gulim /Encoding /Identity-H /DescendantFonts [6 0 R] /ToUnicode 7 0 R >>',
    stream(draw),
    '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Gulim /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 8 0 R /DW 1000 >>',
    stream(cmap),
    '<< /Type /FontDescriptor /FontName /Gulim /Flags 4 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 900 /Descent -200 /CapHeight 700 /StemV 80 >>',
  ]
  let out = '%PDF-1.7\n'
  const offsets = objects.map((o, i) => {
    const at = out.length
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
    return at
  })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}
await save('한글 문서.pdf', pdf(body))
await save('글 없음.pdf', pdf(''))
await save('한글 글.txt', `${body}\n`)
await save('완성형 글.txt', iconv.encode(`${body} 뷁 똠방각하\n`, 'cp949'))
