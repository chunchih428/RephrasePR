#!/usr/bin/env bash
set -euo pipefail

# Host preparation only. Does not start the app, publish ports, alter SSH,
# configure swap, enable hosted AI, or satisfy the production release gate.
mode="${1:---dry-run}"
if [[ "$mode" != "--dry-run" && "$mode" != "--apply" ]]; then
  printf 'Usage: bash install-docker.sh [--dry-run|--apply]\n' >&2
  exit 2
fi
if [[ "$#" -gt 1 || "$EUID" -ne 0 ]]; then
  printf 'Run as root with at most one mode argument.\n' >&2
  exit 2
fi
. /etc/os-release
if [[ "$ID" != "ubuntu" || "$VERSION_ID" != "24.04" || "$(dpkg --print-architecture)" != "amd64" ]]; then
  printf 'This reviewed bootstrap supports only Ubuntu 24.04 amd64.\n' >&2
  exit 1
fi

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
for name in docker.sources daemon.json; do
  if [[ ! -f "$script_dir/$name" ]]; then
    printf 'Missing bootstrap input: %s\n' "$name" >&2
    exit 1
  fi
done

# Refuse to replace existing configuration or an existing container runtime.
# Re-running after a completed installation requires inspection, not overwrite.
for target in /etc/apt/keyrings/docker.asc /etc/apt/sources.list.d/docker.sources /etc/docker/daemon.json; do
  if [[ -e "$target" || -L "$target" ]]; then
    printf 'Existing configuration requires review: %s\n' "$target" >&2
    exit 1
  fi
done
for package in docker.io docker-compose docker-compose-v2 podman-docker containerd runc docker-ce docker-ce-cli containerd.io; do
  if [[ "$(dpkg-query -W -f='${Status}' "$package" 2>/dev/null || true)" == 'install ok installed' ]]; then
    printf 'Existing runtime requires review: %s\n' "$package" >&2
    exit 1
  fi
done

printf 'Plan: install official Docker packages and bounded daemon logging.\n'
printf 'No containers or public services will be deployed. SSH and firewall policy are unchanged.\n'
if [[ "$mode" == "--dry-run" ]]; then
  exit 0
fi

export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=l
apt-get -o DPkg::Lock::Timeout=60 update
apt-get -o DPkg::Lock::Timeout=60 install -y --no-install-recommends ca-certificates curl
install -d -m 0755 /etc/apt/keyrings /etc/docker
key_file="$(mktemp /etc/apt/keyrings/review-stack-docker.XXXXXX)"
curl --proto '=https' --tlsv1.2 --fail --silent --show-error --retry 2 \
  https://download.docker.com/linux/ubuntu/gpg --output "$key_file"
install -m 0644 "$key_file" /etc/apt/keyrings/docker.asc
install -m 0644 "$script_dir/docker.sources" /etc/apt/sources.list.d/docker.sources
install -m 0644 "$script_dir/daemon.json" /etc/docker/daemon.json
apt-get -o DPkg::Lock::Timeout=60 update
apt-get -o DPkg::Lock::Timeout=60 install -y --no-install-recommends \
  docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker
docker version --format '{{.Server.Version}}'
docker compose version
docker info --format 'Logging driver: {{.LoggingDriver}}; containers: {{.Containers}}'
