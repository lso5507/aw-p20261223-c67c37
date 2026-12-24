// utilityProcess에서 파일 하나를 읽고 결과를 돌려준다. 시간 초과·취소는 부모가 프로세스를 끝낸다.
import { extractFile } from './extract.js'

process.parentPort.once('message', async ({ data }) => process.parentPort.postMessage(await extractFile(data)))
