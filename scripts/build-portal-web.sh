#!/usr/bin/env bash
set -euo pipefail

# Build helper for the Flutter Web resident portal (mobile/).
# Installs and caches a pinned Flutter SDK when not already on PATH,
# resolves API_BASE_URL from API_BASE_URL or Render's API_HOST,
# and outputs the release bundle to mobile/build/web.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MOBILE_DIR="${ROOT_DIR}/mobile"
FLUTTER_VERSION="${FLUTTER_VERSION:-3.47.1}"
FLUTTER_CACHE_DIR="${FLUTTER_CACHE_DIR:-${XDG_CACHE_HOME:-${HOME}/.cache}/flutter-sdk}"

resolve_api_base_url() {
  local raw=""
  if [[ -n "${API_BASE_URL:-}" ]]; then
    raw="${API_BASE_URL}"
  elif [[ -n "${API_HOST:-}" ]]; then
    raw="${API_HOST}"
  else
    echo "Error: Set API_BASE_URL (e.g. https://api.example.com/api/v1) or API_HOST (e.g. pg-api.onrender.com)." >&2
    exit 1
  fi

  # Trim surrounding whitespace
  raw="${raw#"${raw%%[![:space:]]*}"}"
  raw="${raw%"${raw##*[![:space:]]}"}"

  if [[ -z "${raw}" ]]; then
    echo "Error: API_BASE_URL / API_HOST must not be empty." >&2
    exit 1
  fi

  if [[ ! "${raw}" =~ ^https?:// ]]; then
    raw="https://${raw}"
  fi

  # Strip trailing slashes
  raw="${raw%/}"

  if [[ "${raw}" != */api/v1 ]]; then
    raw="${raw}/api/v1"
  fi

  printf '%s' "${raw}"
}

ensure_flutter() {
  if [[ "${FORCE_FLUTTER_INSTALL:-0}" != "1" ]] && command -v flutter >/dev/null 2>&1; then
    echo "Using existing Flutter SDK: $(command -v flutter)"
    return 0
  fi

  local sdk_dir="${FLUTTER_CACHE_DIR}/${FLUTTER_VERSION}"
  if [[ ! -x "${sdk_dir}/bin/flutter" ]]; then
    echo "Installing Flutter SDK ${FLUTTER_VERSION} into ${sdk_dir}..."
    mkdir -p "${FLUTTER_CACHE_DIR}"
    rm -rf "${sdk_dir}"
    git clone --depth 1 --branch "${FLUTTER_VERSION}" https://github.com/flutter/flutter.git "${sdk_dir}"
  else
    echo "Using cached Flutter SDK ${FLUTTER_VERSION} at ${sdk_dir}"
  fi

  export PATH="${sdk_dir}/bin:${PATH}"
}

RESOLVED_API_BASE_URL="$(resolve_api_base_url)"
ensure_flutter

echo "Building Flutter Web portal with API_BASE_URL=${RESOLVED_API_BASE_URL}"
cd "${MOBILE_DIR}"
flutter config --enable-web >/dev/null 2>&1 || true
flutter pub get
flutter build web --release --dart-define="API_BASE_URL=${RESOLVED_API_BASE_URL}"
echo "Portal web bundle written to ${MOBILE_DIR}/build/web"
