#!/bin/sh
# Starts the SonarQube MCP server on stdio.
#
# Prefers local Java 21+: a process on this machine uses its network, VPNs included. A
# Docker Desktop container runs in its own VM, which may not see a VPN that runs inside WSL
# or Linux, and then gets "connection refused" from a private SonarQube Server.
#
# The jar is copied once from the official image into the cache folder, and copied again
# when the local image changes (after `docker pull sonarsource/sonarqube-mcp`).
set -e

image=sonarsource/sonarqube-mcp
cache="${XDG_CACHE_HOME:-$HOME/.cache}/sonarqube-mcp"
jar="$cache/sonarqube-mcp-server.jar"

java_major() {
  java -version 2>&1 | sed -n '1s/.*version "\([0-9]*\).*/\1/p'
}

refresh_jar() {
  image_id=$(docker image inspect --format '{{.Id}}' "$image" 2>/dev/null || true)
  if [ -z "$image_id" ]; then
    [ -f "$jar" ] && return 0
    docker pull -q "$image" >&2
    image_id=$(docker image inspect --format '{{.Id}}' "$image")
  fi
  [ -f "$jar" ] && [ "$(cat "$cache/image-id" 2>/dev/null)" = "$image_id" ] && return 0
  mkdir -p "$cache"
  container=$(docker create "$image")
  docker cp -q "$container:/app/sonarqube-mcp-server.jar" "$jar.tmp" >&2 || true
  docker rm "$container" >/dev/null
  [ -f "$jar.tmp" ] || return 1
  mv "$jar.tmp" "$jar"
  echo "$image_id" > "$cache/image-id"
}

if command -v java >/dev/null 2>&1 && [ "$(java_major)" -ge 21 ] 2>/dev/null \
  && refresh_jar && [ -f "$jar" ]; then
  mkdir -p "$cache/storage"
  STORAGE_PATH="$cache/storage" exec java -jar "$jar"
fi

exec docker run -i --rm --init \
  -e SONARQUBE_URL -e SONARQUBE_TOKEN -e SONARQUBE_READ_ONLY "$image"
