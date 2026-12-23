#!/bin/sh
# 개발 서버(glibc 2.28)에서는 공식 llama-server가 바로 실행되지 않아 컨테이너로 감싼다.
# 사용: LLAMA_SERVER_PATH=$PWD/scripts/dev-llama-docker.sh
bin="$(cd "$(dirname "$0")/../vendor/llama/linux-arm64" && pwd)"
exec docker run --rm --init --network host --cpus "${LLAMA_CPUS:-3}" -e LLAMA_API_KEY \
  -v "$bin:$bin:ro" -v "$PWD:$PWD:ro" -w "$PWD" \
  --entrypoint "$bin/llama-server" ghcr.io/ggml-org/llama.cpp:server "$@"
