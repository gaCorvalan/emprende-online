#!/usr/bin/env bash
# Verifica CMS + tienda de la misma forma en cada cambio.
# Uso, desde cualquier directorio:
#   scripts/verify.sh
#   scripts/verify.sh --skip-screens
#   scripts/verify.sh --only cms
#   scripts/verify.sh --only storefront
# Con --only storefront, STRAPI_URL apunta al CMS (por defecto http://127.0.0.1:1337).

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CMS="$ROOT/apps/cms"
STORE="$ROOT/apps/storefront"
OUT="$ROOT/verify-output"
LOGS="$OUT/logs"
NVMRC="$ROOT/.nvmrc"
DB_REL=".tmp/verify-data.db"
DB_FILE="$CMS/$DB_REL"
CMS_PORT="${CMS_PORT:-1337}"
PREVIEW_PORT="${PREVIEW_PORT:-4321}"

ONLY=""
SKIP_SCREENS=0
FAILED=0
STARTED=$SECONDS
declare -a LINES=()
declare -a PIDS=()

usage() {
  cat <<'EOF'
Uso: scripts/verify.sh [--skip-screens] [--only cms|storefront]

  --skip-screens     no abre el navegador; igual corre pruebas, build y preview
  --only cms         Node, npm ci, build, arranque y seed del CMS
  --only storefront  Node, npm ci, pruebas, build, preview y capturas
                     El CMS tiene que responder en STRAPI_URL
                     (si no está, http://127.0.0.1:1337).
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-screens)
      SKIP_SCREENS=1
      shift
      ;;
    --only)
      if [[ $# -lt 2 ]]; then
        usage >&2
        exit 2
      fi
      ONLY="$2"
      shift 2
      ;;
    --only=*)
      ONLY="${1#--only=}"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      printf 'argumento desconocido: %s\n' "$1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [[ -n "$ONLY" && "$ONLY" != "cms" && "$ONLY" != "storefront" ]]; then
  printf -- '--only acepta cms o storefront (recibí %s)\n' "$ONLY" >&2
  exit 2
fi

want_cms=1
want_store=1
if [[ "$ONLY" == "cms" ]]; then
  want_store=0
elif [[ "$ONLY" == "storefront" ]]; then
  want_cms=0
fi

report() {
  local line
  line="$(printf '%-4s  %-20s  %s' "$1" "$2" "$3")"
  LINES+=("$line")
  printf '%s\n' "$line"
}

track() {
  PIDS+=("$1")
}

stop_pid() {
  local pid="$1"
  [[ -n "$pid" ]] || return 0
  if kill -0 "$pid" 2>/dev/null; then
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
  fi
}

cleanup() {
  set +e
  local pid chrome_pid
  for pid in "${PIDS[@]+"${PIDS[@]}"}"; do
    stop_pid "$pid"
  done
  if [[ -f "$OUT/chrome.pid" ]]; then
    chrome_pid="$(cat "$OUT/chrome.pid" 2>/dev/null || true)"
    stop_pid "$chrome_pid"
  fi
  sleep 1
  for pid in "${PIDS[@]+"${PIDS[@]}"}"; do
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true
    fi
  done
  if [[ -f "$OUT/chrome.pid" ]]; then
    chrome_pid="$(cat "$OUT/chrome.pid" 2>/dev/null || true)"
    if [[ -n "$chrome_pid" ]] && kill -0 "$chrome_pid" 2>/dev/null; then
      kill -KILL -- "-$chrome_pid" 2>/dev/null || kill -KILL "$chrome_pid" 2>/dev/null || true
    fi
    rm -f "$OUT/chrome.pid"
  fi
  set -e
}

finish() {
  local code=$?
  trap - EXIT INT TERM
  cleanup
  local elapsed=$((SECONDS - STARTED))
  printf '\n--------\n'
  local line
  for line in "${LINES[@]+"${LINES[@]}"}"; do
    printf '%s\n' "$line"
  done
  if [[ "$FAILED" -eq 0 && "$code" -eq 0 ]]; then
    printf 'Result: PASS in %dm %02ds\n' $((elapsed / 60)) $((elapsed % 60))
    exit 0
  fi
  printf 'Result: FAIL in %dm %02ds\n' $((elapsed / 60)) $((elapsed % 60))
  exit 1
}

trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

fail() {
  local name="$1" detail="$2" log="${3:-}"
  FAILED=1
  report FAIL "$name" "$detail"
  if [[ -n "$log" && -f "$log" ]]; then
    if [[ ! -s "$log" ]]; then
      printf '%s\n' "--- $log está vacío ---"
    else
      printf '%s\n' "--- $log (últimas 40 líneas) ---"
      tail -n 40 "$log" || true
      printf '%s\n' "--- fin ---"
    fi
  fi
  exit 1
}

run_logged() {
  local log="$1"
  shift
  local code=0
  timeout "$@" >>"$log" 2>&1 || code=$?
  return "$code"
}

ensure_uploads() {
  local uploads="$CMS/public/uploads"
  if [[ -e "$uploads" && ! -d "$uploads" ]]; then
    fail cms-start "public/uploads existe y no es una carpeta" ""
  fi
  mkdir -p "$uploads"
}

fresh_database() {
  mkdir -p "$(dirname "$DB_FILE")"
  rm -f "$DB_FILE" "${DB_FILE}-journal" "${DB_FILE}-wal" "${DB_FILE}-shm"
}

port_busy() {
  local port="$1"
  curl -sf --max-time 2 -o /dev/null "http://127.0.0.1:${port}/" \
    || curl -sf --max-time 2 -o /dev/null "http://127.0.0.1:${port}/_health"
}

lock_hash() {
  sha256sum "$1/package-lock.json" | awk '{print $1}'
}

npm_ci_if_needed() {
  local dir="$1" name="$2"
  local stamp="$dir/node_modules/.verify-lock-sha256"
  local current
  current="$(lock_hash "$dir")"
  if [[ -d "$dir/node_modules" && -f "$stamp" && "$(cat "$stamp")" == "$current" ]]; then
    report PASS "$name" "lockfile sin cambios"
    return 0
  fi
  local reason="node_modules no está"
  if [[ -d "$dir/node_modules" ]]; then
    reason="cambió el lockfile"
  fi
  local log="$LOGS/${name}.log"
  local code=0
  : >"$log"
  printf '>> %s (%s)\n' "$name" "$reason"
  (
    cd "$dir"
    run_logged "$log" 900 npm ci
  ) || code=$?
  if [[ "$code" -ne 0 ]]; then
    fail "$name" "npm ci salió $code; ver $log" "$log"
  fi
  printf '%s\n' "$current" >"$dir/node_modules/.verify-lock-sha256"
  report PASS "$name" "$reason"
}

cms_inputs_hash() {
  (
    cd "$CMS"
    find src config package.json package-lock.json tsconfig.json scripts/seed.js -type f -print0 \
      | sort -z \
      | xargs -0 sha256sum \
      | sha256sum \
      | awk '{print $1}'
  )
}

admin_bundle_ready() {
  [[ -f "$CMS/dist/build/index.html" || -f "$CMS/build/index.html" ]]
}

build_cms_once() {
  local log="$1"
  local code=0
  (
    cd "$CMS"
    # production recién en el build: npm ci ya instaló las devDependencies
    NODE_ENV=production run_logged "$log" 900 npm run build
  ) || code=$?
  printf '%s' "$code"
}

build_cms() {
  local stamp="$CMS/dist/.verify-build-stamp"
  local current
  current="$(cms_inputs_hash)"
  if admin_bundle_ready && [[ -f "$stamp" && "$(cat "$stamp")" == "$current" ]]; then
    report PASS cms-build "admin ya armado"
    return 0
  fi
  local log="$LOGS/cms-build.log"
  : >"$log"
  printf '>> cms-build\n'
  local code
  code="$(build_cms_once "$log")"
  code="${code//$'\n'/}"
  if [[ "$code" -ne 0 && ! -s "$log" ]]; then
    printf 'cms build salió %s sin escribir nada; limpio dist/build/.strapi y reintento una vez\n' "$code" | tee -a "$log"
    rm -rf "$CMS/dist" "$CMS/build" "$CMS/.strapi" "$CMS/.cache" "$CMS/tsconfig.tsbuildinfo"
    code="$(build_cms_once "$log")"
  fi
  if [[ "$code" -ne 0 && ! -s "$log" ]] && admin_bundle_ready; then
    printf 'cms build salió %s sin mensaje, pero dist/build/index.html está; sigo\n' "$code" | tee -a "$log"
    code=0
  fi
  if [[ "$code" -ne 0 ]]; then
    local detail="npm run build salió $code"
    if [[ ! -s "$log" ]]; then
      detail="npm run build salió $code y no escribió nada"
    elif [[ "$code" -eq 137 ]]; then
      detail="npm run build fue matado (137), suele ser falta de memoria"
    fi
    fail cms-build "$detail; ver $log" "$log"
  fi
  if ! admin_bundle_ready; then
    fail cms-build "el build salió 0 y no dejó dist/build/index.html" "$log"
  fi
  mkdir -p "$(dirname "$stamp")"
  printf '%s\n' "$current" >"$stamp"
  report PASS cms-build "admin listo"
}

start_cms() {
  ensure_uploads
  fresh_database
  if port_busy "$CMS_PORT"; then
    fail cms-start "el puerto ${CMS_PORT} ya está en uso; no lo voy a matar" ""
  fi
  local log="$LOGS/cms-start.log"
  : >"$log"
  printf '>> cms-start\n'
  (
    cd "$CMS"
    setsid --wait env \
      NODE_ENV=production \
      DATABASE_CLIENT=sqlite \
      DATABASE_FILENAME="$DB_REL" \
      HOST=127.0.0.1 \
      PORT="$CMS_PORT" \
      CLOUDINARY_NAME= \
      CLOUDINARY_KEY= \
      CLOUDINARY_SECRET= \
      npm run start >"$log" 2>&1 &
    printf '%s\n' "$!" >"$OUT/cms.pid"
  )
  local pid
  pid="$(cat "$OUT/cms.pid")"
  track "$pid"

  local deadline=$((SECONDS + 180))
  while (( SECONDS < deadline )); do
    if ! kill -0 "$pid" 2>/dev/null; then
      fail cms-start "el proceso terminó antes de responder; ver $log" "$log"
    fi
    if curl -sf --max-time 2 -o /dev/null "http://127.0.0.1:${CMS_PORT}/_health" \
      && curl -sf --max-time 2 -o /dev/null "http://127.0.0.1:${CMS_PORT}/admin/init"; then
      if [[ ! -s "$DB_FILE" ]]; then
        fail cms-start "respondió, pero no creó $DB_FILE (la base no quedó aislada)" "$log"
      fi
      report PASS cms-start "http://127.0.0.1:${CMS_PORT}"
      return 0
    fi
    sleep 2
  done
  fail cms-start "no respondió en 180s; ver $log" "$log"
}

seed_cms() {
  local log="$LOGS/cms-seed.log"
  local code=0
  printf '>> cms-seed\n'
  (
    cd "$CMS"
    # El seed se niega si NODE_ENV=production. El CMS ya arrancó en el suyo.
    env -u NODE_ENV \
      DATABASE_CLIENT=sqlite \
      PORT="$CMS_PORT" \
      timeout 180 npm run seed
  ) >"$log" 2>&1 || code=$?
  if [[ "$code" -eq 124 ]]; then
    fail cms-seed "npm run seed superó 180s; ver $log" "$log"
  fi
  if [[ "$code" -ne 0 ]]; then
    fail cms-seed "npm run seed salió $code; ver $log" "$log"
  fi
  local products
  # curl trata [ ] como un glob. Node pide el total publicado.
  products="$(node -e '
    const url = process.argv[1];
    fetch(url).then(async (response) => {
      const body = await response.json();
      const total = body && body.meta && body.meta.pagination && body.meta.pagination.total;
      if (!response.ok || typeof total !== "number") process.exit(1);
      process.stdout.write(String(total));
    }).catch(() => process.exit(1));
  ' "http://127.0.0.1:${CMS_PORT}/api/products?pagination[pageSize]=1" 2>>"$log")" \
    || fail cms-seed "la API de productos no devolvió el total; ver $log" "$log"
  if [[ "$products" -lt 4 ]]; then
    fail cms-seed "la API publicó $products productos; el seed deja 4" "$log"
  fi
  report PASS cms-seed "$products productos en la API"
}

check_node() {
  if [[ ! -f "$NVMRC" ]]; then
    fail node "no está $NVMRC" ""
  fi
  local expected actual
  expected="$(tr -d '[:space:]' <"$NVMRC")"
  actual="$(node -v 2>/dev/null | sed 's/^v//' || true)"
  if [[ -z "$actual" ]]; then
    fail node "node no está en el PATH" ""
  fi
  if [[ "$actual" != "$expected" ]]; then
    fail node "node es $actual y .nvmrc pide $expected (nvm use)" ""
  fi
  report PASS node "v$actual coincide con .nvmrc"
}

cms_reachable() {
  local base="${STRAPI_URL:-http://127.0.0.1:1337}"
  base="${base%/}"
  STRAPI_URL="$base"
  local url="$base/api/products?pagination[pageSize]=1"
  local code
  code="$(curl -g -s -o /dev/null -w '%{http_code}' --max-time 5 "$url" || true)"
  if [[ "$code" != "200" ]]; then
    fail storefront-cms "CMS inalcanzable en $base (HTTP ${code:-000})" ""
  fi
  report PASS storefront-cms "$base"
}

storefront_tests() {
  local log="$LOGS/storefront-test.log"
  local code=0
  : >"$log"
  printf '>> storefront-test\n'
  (
    cd "$STORE"
    run_logged "$log" 180 npm test
  ) || code=$?
  if [[ "$code" -ne 0 ]]; then
    fail storefront-test "npm test salió $code; ver $log" "$log"
  fi
  local summary
  summary="$(grep -E '^# (tests|pass|fail) ' "$log" | tr '\n' ' ' | sed 's/ *$//')"
  report PASS storefront-test "${summary:-npm test}"
}

storefront_build() {
  local log="$LOGS/storefront-build.log"
  local code=0
  : >"$log"
  printf '>> storefront-build\n'
  (
    cd "$STORE"
    STRAPI_URL="$STRAPI_URL" run_logged "$log" 300 npm run build
  ) || code=$?
  if [[ "$code" -ne 0 ]]; then
    fail storefront-build "npm run build salió $code; ver $log" "$log"
  fi
  if [[ ! -f "$STORE/dist/index.html" ]]; then
    fail storefront-build "el build no dejó dist/index.html" "$log"
  fi
  report PASS storefront-build "STRAPI_URL=$STRAPI_URL"
}

start_preview() {
  if port_busy "$PREVIEW_PORT"; then
    fail storefront-preview "el puerto ${PREVIEW_PORT} ya está en uso" ""
  fi
  local log="$LOGS/storefront-preview.log"
  : >"$log"
  printf '>> storefront-preview\n'
  (
    cd "$STORE"
    setsid --wait npm run preview -- --host 127.0.0.1 --port "$PREVIEW_PORT" >"$log" 2>&1 &
    printf '%s\n' "$!" >"$OUT/preview.pid"
  )
  local pid
  pid="$(cat "$OUT/preview.pid")"
  track "$pid"
  local deadline=$((SECONDS + 60))
  while (( SECONDS < deadline )); do
    if ! kill -0 "$pid" 2>/dev/null; then
      fail storefront-preview "la preview terminó sola; ver $log" "$log"
    fi
    if curl -sf --max-time 2 -o /dev/null "http://127.0.0.1:${PREVIEW_PORT}/"; then
      report PASS storefront-preview "http://127.0.0.1:${PREVIEW_PORT}"
      return 0
    fi
    sleep 1
  done
  fail storefront-preview "no respondió en 60s; ver $log" "$log"
}

take_screens() {
  if [[ "$SKIP_SCREENS" -eq 1 ]]; then
    report SKIP screenshots "--skip-screens"
    return 0
  fi
  local log="$LOGS/screenshots.log"
  local code=0
  : >"$log"
  printf '>> screenshots\n'
  run_logged "$log" 120 node "$ROOT/scripts/verify-screens.mjs" \
    --base "http://127.0.0.1:${PREVIEW_PORT}" \
    --out "$OUT" || code=$?
  if [[ "$code" -ne 0 ]]; then
    local detail="salieron con código $code"
    if [[ "$code" -eq 124 ]]; then
      detail="superaron 120s y se cortó el navegador"
    fi
    fail screenshots "$detail; ver $log" "$log"
  fi
  local name
  for name in catalogo.png filtros.png producto.png; do
    if [[ ! -s "$OUT/$name" ]]; then
      fail screenshots "falta $name" "$log"
    fi
  done
  if [[ -f "$OUT/chrome.pid" ]] && kill -0 "$(cat "$OUT/chrome.pid")" 2>/dev/null; then
    fail screenshots "Chrome sigue abierto" "$log"
  fi
  report PASS screenshots "catalogo.png filtros.png producto.png (390x844)"
}

mkdir -p "$LOGS"
check_node

if [[ "$want_cms" -eq 1 ]]; then
  npm_ci_if_needed "$CMS" npm-ci-cms
else
  report SKIP npm-ci-cms "--only storefront"
fi

if [[ "$want_store" -eq 1 ]]; then
  npm_ci_if_needed "$STORE" npm-ci-storefront
else
  report SKIP npm-ci-storefront "--only cms"
fi

if [[ "$want_cms" -eq 1 ]]; then
  if [[ ! -f "$CMS/.env" ]]; then
    cp "$CMS/.env.example" "$CMS/.env"
  fi
  build_cms
  start_cms
  seed_cms
  STRAPI_URL="http://127.0.0.1:${CMS_PORT}"
else
  report SKIP cms-build "--only storefront"
  report SKIP cms-start "--only storefront"
  report SKIP cms-seed "--only storefront"
fi

if [[ "$want_store" -eq 1 ]]; then
  if [[ "$want_cms" -eq 0 ]]; then
    cms_reachable
  fi
  storefront_tests
  storefront_build
  start_preview
  take_screens
else
  report SKIP storefront-test "--only cms"
  report SKIP storefront-build "--only cms"
  report SKIP storefront-preview "--only cms"
  report SKIP screenshots "--only cms"
fi
