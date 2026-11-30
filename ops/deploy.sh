#!/bin/bash
set -euo pipefail
umask 027
export LC_ALL=C

# Deployment script executed on EC2 via SSH restricted key (D-121, SEC-WEB-01).
# Installed as root:root 0755 at /opt/hexablock/deploy.sh; sudoers keeps SSH_ORIGINAL_COMMAND.

validate_tag() {
  local tag="${1:-}"
  if [[ "$tag" == *$'\n'* || "$tag" == *$'\r'* || ! "$tag" =~ ^sha-[0-9a-f]{40}$ ]]; then
    printf 'Invalid deployment tag\n' >&2
    return 1
  fi
}

deploy_release() {
  local tag="$1"
  local deploy_dir="$2"
  local docker_bin="$3"
  local sha256_bin="$4"
  local script_file="$5"
  local timeout_s="${6:-120}"
  local poll_s="${7:-2}"

  validate_tag "$tag"

  "$sha256_bin" -- "$script_file"

  if [[ ! -f "$deploy_dir/docker-compose.yml" || ! -f "$deploy_dir/.env" ]]; then
    printf 'Missing docker-compose.yml or .env in deployment directory\n' >&2
    return 1
  fi

  local tmp_tag
  tmp_tag="$(mktemp "$deploy_dir/.image-tag.XXXXXX")"
  if ! chmod 0600 "$tmp_tag" || ! printf 'API_IMAGE_TAG=%s\n' "$tag" > "$tmp_tag" || ! mv "$tmp_tag" "$deploy_dir/.image-tag"; then
    rm -f "$tmp_tag"
    return 1
  fi

  local compose_args=(
    compose
    --project-directory "$deploy_dir"
    --env-file "$deploy_dir/.env"
    --env-file "$deploy_dir/.image-tag"
    -f "$deploy_dir/docker-compose.yml"
  )

  "$docker_bin" "${compose_args[@]}" pull api
  "$docker_bin" "${compose_args[@]}" up -d --no-build --remove-orphans

  local container_id
  container_id="$("$docker_bin" "${compose_args[@]}" ps -q api)"
  if [[ -z "$container_id" ]]; then
    printf 'API container was not created\n' >&2
    return 1
  fi

  local elapsed=0
  while true; do
    local state status health
    state="$("$docker_bin" inspect --format '{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$container_id")"
    status="${state%%|*}"
    health="${state#*|}"

    if [[ "$status" == "running" && "$health" == "healthy" ]]; then
      break
    fi
    if [[ "$status" == "exited" || "$status" == "dead" || "$health" == "unhealthy" ]]; then
      printf 'API container failed health check (%s)\n' "$state" >&2
      return 1
    fi
    if (( elapsed >= timeout_s )); then
      printf 'Timed out waiting for API health check\n' >&2
      return 1
    fi
    if (( poll_s > 0 )); then
      sleep "$poll_s"
    fi
    (( elapsed += poll_s > 0 ? poll_s : 1 ))
  done

  "$docker_bin" image prune -f
}

main() {
  export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
  export LC_ALL=C
  local script_path="/opt/hexablock/deploy.sh"
  local deploy_dir="/opt/hexablock"
  local docker_bin="/usr/bin/docker"
  local sudo_bin="/usr/bin/sudo"
  local sha256_bin="/usr/bin/sha256sum"

  if (( $# != 0 )); then
    printf 'Unexpected arguments\n' >&2
    return 1
  fi

  local raw_tag="${SSH_ORIGINAL_COMMAND:-}"
  validate_tag "$raw_tag"

  if (( $(id -u) != 0 )); then
    exec "$sudo_bin" -n "$script_path"
  fi

  deploy_release "$raw_tag" "$deploy_dir" "$docker_bin" "$sha256_bin" "$script_path" 120 2
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
