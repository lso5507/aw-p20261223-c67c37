// 고정한 llama.cpp 배포본. 해시는 GitHub Release의 asset digest와 내려받은 파일로 확인했다.
export const LLAMA_TAG = 'b13656'
export const LLAMA_ASSETS = {
  'win32-x64': {
    name: 'llama-b13656-bin-win-vulkan-x64.zip',
    sha256: '8235422914b401f9f7c59ec2e7f735ac77f4e6b9ef8779617b0c131c09dba1fb',
  },
  'darwin-arm64': {
    name: 'llama-b13656-bin-macos-arm64.tar.gz',
    sha256: '4b1d5e8023ec516558b4bb900bee3c2746a64fb86d8c606c54034f05ca635013',
  },
  'linux-arm64': {
    name: 'llama-b13656-bin-ubuntu-arm64.tar.gz',
    sha256: '0b723454378b80f31b2f929a2507eb0e433485179f80d864d76018ca3fdc2afa',
  },
}
