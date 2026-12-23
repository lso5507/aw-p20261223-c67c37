// Windows 실행 파일·DLL이 요구하는 DLL이 같은 폴더나 Windows 기본 제공에 있는지 확인한다.
// CI 러너에는 VC++ 런타임이 시스템에 깔려 있어 실행 검사만으로는 빠진 DLL을 알 수 없다.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const SYSTEM = /^(api-ms-win-|ext-ms-)|^(kernel32|user32|advapi32|shell32|ole32|oleaut32|ws2_32|crypt32|bcrypt|ntdll|psapi|dbghelp|shlwapi|version|winmm|secur32|iphlpapi|userenv|gdi32)\.dll$/
// 그래픽 드라이버가 설치한다. 없으면 Vulkan 백엔드만 빠지고 CPU로 동작한다.
const DRIVER = /^vulkan-1\.dll$/

function imports(file) {
  const b = readFileSync(file)
  const pe = b.readUInt32LE(0x3c)
  const sections = b.readUInt16LE(pe + 6)
  const optional = pe + 24
  const table = optional + b.readUInt16LE(pe + 20)
  const directories = optional + (b.readUInt16LE(optional) === 0x20b ? 112 : 96)
  const toOffset = (rva) => {
    for (let i = 0; i < sections; i++) {
      const s = table + i * 40
      const address = b.readUInt32LE(s + 12)
      if (rva >= address && rva < address + Math.max(b.readUInt32LE(s + 8), b.readUInt32LE(s + 16))) {
        return rva - address + b.readUInt32LE(s + 20)
      }
    }
    throw new Error(`${file}: RVA ${rva}`)
  }
  const names = []
  const rva = b.readUInt32LE(directories + 8)
  for (let at = rva ? toOffset(rva) : 0; at && b.readUInt32LE(at + 12); at += 20) {
    const start = toOffset(b.readUInt32LE(at + 12))
    names.push(b.toString('latin1', start, b.indexOf(0, start)).toLowerCase())
  }
  return names
}

const dir = process.argv[2]
const present = new Set(readdirSync(dir).map((n) => n.toLowerCase()))
const missing = new Map()
for (const name of present) {
  if (!/\.(exe|dll)$/.test(name)) continue
  const real = readdirSync(dir).find((n) => n.toLowerCase() === name)
  for (const needed of imports(path.join(dir, real))) {
    if (present.has(needed) || SYSTEM.test(needed) || DRIVER.test(needed)) continue
    missing.set(needed, [...(missing.get(needed) ?? []), name])
  }
}
if (missing.size) {
  for (const [dll, users] of missing) console.error(`없음: ${dll} <- ${users.slice(0, 4).join(', ')}`)
  process.exit(1)
}
console.log('필요한 DLL이 모두 있습니다.')
