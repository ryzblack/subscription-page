#!/usr/bin/env bash
set -euo pipefail

# Safe updater for Remnawave Subscription Page (Docker Compose).
# Updates ONLY the target subscription-page service, preserving existing
# configuration, .env, networks, ports, volumes, domains, and sibling services.

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_DIR_NAME=".subpage-backups"
IMAGE_REPO_DEFAULT="remnawave-subscription-page-custom"
ROLLBACK_REPO="remnawave-subscription-page-rollback"

TARGET_PATH=""
TARGET_SERVICE=""
SOURCE_DIR="$SCRIPT_DIR"
CUSTOM_IMAGE=""
HEALTH_TIMEOUT=90
DRY_RUN=0
ROLLBACK_MODE=0
ROLLBACK_BACKUP=""
NO_CACHE=0

COMPOSE_CMD=()
COMPOSE_FILE=""
COMPOSE_DIR=""
TEMP_FILES=()

cleanup() {
    local f
    for f in "${TEMP_FILES[@]:-}"; do
        if [[ -n "$f" && -e "$f" ]]; then
            rm -f "$f"
        fi
    done
}
trap cleanup EXIT

log()  { printf '[INFO]  %s\n' "$*"; }
ok()   { printf '[OK]    %s\n' "$*"; }
warn() { printf '[WARN]  %s\n' "$*" >&2; }
err()  { printf '[ERROR] %s\n' "$*" >&2; }
die()  { err "$*"; exit 1; }

usage() {
    cat <<'EOF'
Usage: ./update.sh [OPTIONS]

Safely replaces the Remnawave Subscription Page image in an existing Docker
Compose deployment with a locally built image from this fork.

Options:
  -p, --path <path>       Target Compose directory or Compose YAML file.
                          If omitted, auto-discovers running or standard
                          Remnawave subscription-page Compose projects.
                          Refuses to guess if multiple candidates exist.
  -s, --service <name>    Compose service name to update (auto-detected if
                          unambiguous).
      --source <dir>      Fork source directory containing Dockerfile
                          (default: directory of update.sh).
      --image <name:tag>  Target Docker image name:tag to build and deploy
                          (default: remnawave-subscription-page-custom:<rev>).
      --timeout <sec>     Readiness/health wait timeout in seconds (default: 90).
      --no-cache          Pass --no-cache to docker build.
      --dry-run           Validate discovery, Compose config, and print planned
                          steps without modifying files, images, or containers.
      --rollback [dir]    Restore the latest (or specified) backup config and
                          previous image for the target service, then verify.
  -h, --help              Show this help message and exit.

Safety guarantees:
  - Touches ONLY the target subscription-page service (--no-deps).
  - Preserves .env, networks, ports, domains, mounts, and panel settings.
  - Creates restricted (0700/0600) backups and tags the previous image locally.
  - Automatically rolls back if startup or health checks fail.
  - Never removes volumes, prunes Docker, or modifies panel/DB/nodes/proxy.
EOF
}

require_cmd() {
    command -v "$1" >/dev/null 2>&1 || die "Required command not found: $1"
}

detect_compose_cmd() {
    if docker compose version >/dev/null 2>&1; then
        COMPOSE_CMD=(docker compose)
    elif command -v docker-compose >/dev/null 2>&1; then
        COMPOSE_CMD=(docker-compose)
    else
        die "Neither 'docker compose' plugin nor 'docker-compose' was found."
    fi
}

parse_args() {
    while [[ $# -gt 0 ]]; do
        case "$1" in
            -h|--help)
                usage
                exit 0
                ;;
            -p|--path)
                [[ $# -ge 2 ]] || die "Option $1 requires an argument."
                TARGET_PATH="$2"
                shift 2
                ;;
            -s|--service)
                [[ $# -ge 2 ]] || die "Option $1 requires an argument."
                TARGET_SERVICE="$2"
                shift 2
                ;;
            --source)
                [[ $# -ge 2 ]] || die "Option $1 requires an argument."
                SOURCE_DIR="$2"
                shift 2
                ;;
            --image)
                [[ $# -ge 2 ]] || die "Option $1 requires an argument."
                CUSTOM_IMAGE="$2"
                shift 2
                ;;
            --timeout)
                [[ $# -ge 2 ]] || die "Option $1 requires an argument."
                [[ "$2" =~ ^[0-9]+$ && "$2" -gt 0 ]] || die "--timeout must be a positive integer."
                HEALTH_TIMEOUT="$2"
                shift 2
                ;;
            --no-cache)
                NO_CACHE=1
                shift
                ;;
            --dry-run)
                DRY_RUN=1
                shift
                ;;
            --rollback)
                ROLLBACK_MODE=1
                if [[ $# -ge 2 && "$2" != -* ]]; then
                    ROLLBACK_BACKUP="$2"
                    shift 2
                else
                    shift
                fi
                ;;
            *)
                die "Unknown argument: $1 (use --help for usage)"
                ;;
        esac
    done
}

find_compose_in_dir() {
    local dir="$1"
    local found=()
    local candidate
    for candidate in \
        "$dir/docker-compose.yml" \
        "$dir/docker-compose.yaml" \
        "$dir/compose.yml" \
        "$dir/compose.yaml" \
        "$dir/docker-compose-prod.yml"; do
        if [[ -f "$candidate" ]]; then
            found+=("$candidate")
        fi
    done
    if [[ ${#found[@]} -eq 1 ]]; then
        printf '%s\n' "${found[0]}"
        return 0
    elif [[ ${#found[@]} -gt 1 ]]; then
        err "Multiple Compose files found in $dir:"
        printf '  - %s\n' "${found[@]}" >&2
        die "Specify the exact Compose file using --path <file>."
    fi
    return 1
}

resolve_compose_target() {
    if [[ -n "$TARGET_PATH" ]]; then
        if [[ -f "$TARGET_PATH" ]]; then
            COMPOSE_FILE="$(cd -- "$(dirname -- "$TARGET_PATH")" && pwd)/$(basename -- "$TARGET_PATH")"
            COMPOSE_DIR="$(dirname -- "$COMPOSE_FILE")"
            return 0
        elif [[ -d "$TARGET_PATH" ]]; then
            local abs_dir
            abs_dir="$(cd -- "$TARGET_PATH" && pwd)"
            COMPOSE_FILE="$(find_compose_in_dir "$abs_dir")" || die "No Compose file found in $abs_dir."
            COMPOSE_DIR="$abs_dir"
            return 0
        else
            die "Path does not exist: $TARGET_PATH"
        fi
    fi

    # Auto-discovery via running containers with Compose labels
    local discovered=()
    local line cfg_files first_cfg
    while IFS= read -r line; do
        [[ -n "$line" ]] || continue
        cfg_files="${line%%|*}"
        first_cfg="${cfg_files%%,*}"
        if [[ -n "$first_cfg" && -f "$first_cfg" ]]; then
            local already=0 item
            for item in "${discovered[@]:-}"; do
                [[ "$item" == "$first_cfg" ]] && already=1
            done
            [[ $already -eq 0 ]] && discovered+=("$first_cfg")
        fi
    done < <(
        docker ps -a \
            --format '{{.Label "com.docker.compose.project.config_files"}}|{{.Label "com.docker.compose.service"}}|{{.Image}}|{{.Names}}' 2>/dev/null \
        | grep -iE 'subscription[-_]?page|subpage' || true
    )

    # Fallback to common Remnawave installation directories if no container labels matched
    if [[ ${#discovered[@]} -eq 0 ]]; then
        local std_dir found_file
        for std_dir in \
            "/opt/remnawave/subscription" \
            "/opt/remnawave-subscription-page" \
            "/opt/remnawave"; do
            if [[ -d "$std_dir" ]]; then
                if found_file="$(find_compose_in_dir "$std_dir" 2>/dev/null)"; then
                    if grep -qiE 'subscription[-_]?page|subpage' "$found_file"; then
                        discovered+=("$found_file")
                    fi
                fi
            fi
        done
    fi

    if [[ ${#discovered[@]} -eq 0 ]]; then
        die "Could not auto-detect a Remnawave Subscription Page Compose project. Pass --path <dir-or-compose-file>."
    elif [[ ${#discovered[@]} -gt 1 ]]; then
        err "Multiple candidate Compose projects detected:"
        printf '  - %s\n' "${discovered[@]}" >&2
        die "Refusing to guess. Please specify one explicitly with --path <file>."
    fi

    COMPOSE_FILE="${discovered[0]}"
    COMPOSE_DIR="$(dirname -- "$COMPOSE_FILE")"
}

compose_exec() {
    "${COMPOSE_CMD[@]}" --project-directory "$COMPOSE_DIR" -f "$COMPOSE_FILE" "$@"
}

resolve_target_service() {
    local all_services=()
    local svc
    while IFS= read -r svc; do
        [[ -n "$svc" ]] && all_services+=("$svc")
    done < <(compose_exec config --services)

    [[ ${#all_services[@]} -gt 0 ]] || die "No services found in $COMPOSE_FILE."

    if [[ -n "$TARGET_SERVICE" ]]; then
        local matched=0
        for svc in "${all_services[@]}"; do
            [[ "$svc" == "$TARGET_SERVICE" ]] && matched=1
        done
        [[ $matched -eq 1 ]] || die "Service '$TARGET_SERVICE' not found in $COMPOSE_FILE (available: ${all_services[*]})."
        return 0
    fi

    local candidates=()
    local img_line
    for svc in "${all_services[@]}"; do
        if [[ "$svc" =~ subscription[-_]?page|subpage ]]; then
            candidates+=("$svc")
            continue
        fi
        img_line="$(get_service_image_from_yaml "$COMPOSE_FILE" "$svc" || true)"
        if [[ "$img_line" =~ remnawave/subscription-page|remnawave-subscription-page ]]; then
            candidates+=("$svc")
        fi
    done

    if [[ ${#candidates[@]} -eq 0 ]]; then
        err "Could not auto-detect subscription-page service in $COMPOSE_FILE."
        err "Available services: ${all_services[*]}"
        die "Please pass --service <name> explicitly."
    elif [[ ${#candidates[@]} -gt 1 ]]; then
        err "Multiple candidate subscription-page services found in $COMPOSE_FILE:"
        printf '  - %s\n' "${candidates[@]}" >&2
        die "Refusing to guess. Please pass --service <name> explicitly."
    fi

    TARGET_SERVICE="${candidates[0]}"
}

# Pure-Python minimal YAML-preserving reader for a service's image field
# (works with standard python3 without external PyYAML dependency).
get_service_image_from_yaml() {
    local file="$1"
    local svc="$2"
    python3 - "$file" "$svc" <<'PY'
import re, sys

file_path, target = sys.argv[1], sys.argv[2]
with open(file_path, "r", encoding="utf-8") as fh:
    lines = fh.readlines()

in_services = False
services_indent = None
in_target = False
target_indent = None

for raw in lines:
    stripped = raw.strip()
    if not stripped or stripped.startswith("#"):
        continue
    indent = len(raw) - len(raw.lstrip(" "))
    if not in_services:
        if re.match(r"^services\s*:", stripped) and indent == 0:
            in_services = True
            services_indent = indent
        continue
    if indent <= services_indent:
        break
    if not in_target:
        m = re.match(r'^([A-Za-z0-9_.-]+)\s*:\s*$', stripped)
        if m and m.group(1) == target:
            in_target = True
            target_indent = indent
        continue
    if indent <= target_indent:
        break
    m = re.match(r'^image\s*:\s*(.+?)\s*(?:#.*)?$', stripped)
    if m:
        val = m.group(1).strip().strip('"').strip("'")
        print(val)
        sys.exit(0)
sys.exit(1)
PY
}

# Updates ONLY the target service's `image:` line (or inserts one right under the
# service block if missing) without touching comments, ordering, env_file, ports,
# networks, labels, mounts, or any sibling services.
update_service_image_in_yaml() {
    local src_file="$1"
    local dst_file="$2"
    local svc="$3"
    local new_image="$4"

    python3 - "$src_file" "$dst_file" "$svc" "$new_image" <<'PY'
import re, sys

src_path, dst_path, target, new_image = sys.argv[1:5]
with open(src_path, "r", encoding="utf-8") as fh:
    lines = fh.readlines()

in_services = False
services_indent = None
in_target = False
target_indent = None
target_header_idx = None
child_indent = None
image_idx = None
image_indent = None

for idx, raw in enumerate(lines):
    stripped = raw.strip()
    if not stripped or stripped.startswith("#"):
        continue
    indent = len(raw) - len(raw.lstrip(" "))
    if not in_services:
        if re.match(r"^services\s*:", stripped) and indent == 0:
            in_services = True
            services_indent = indent
        continue
    if indent <= services_indent:
        break
    if not in_target:
        m = re.match(r'^([A-Za-z0-9_.-]+)\s*:\s*$', stripped)
        if m and m.group(1) == target:
            in_target = True
            target_indent = indent
            target_header_idx = idx
        continue
    if indent <= target_indent:
        break
    if child_indent is None:
        child_indent = indent
    if indent == child_indent and re.match(r'^image\s*:', stripped):
        image_idx = idx
        image_indent = indent
        break

if target_header_idx is None:
    sys.stderr.write(f"Service '{target}' not found in {src_path}\n")
    sys.exit(1)

if image_idx is not None:
    lines[image_idx] = f"{' ' * image_indent}image: {new_image}\n"
else:
    insert_indent = child_indent if child_indent is not None else (target_indent + 2)
    lines.insert(target_header_idx + 1, f"{' ' * insert_indent}image: {new_image}\n")

with open(dst_path, "w", encoding="utf-8") as fh:
    fh.writelines(lines)
PY
}

determine_target_image_tag() {
    if [[ -n "$CUSTOM_IMAGE" ]]; then
        return 0
    fi
    local rev="local"
    if command -v git >/dev/null 2>&1 && git -C "$SOURCE_DIR" rev-parse --short HEAD >/dev/null 2>&1; then
        rev="$(git -C "$SOURCE_DIR" rev-parse --short HEAD)"
    fi
    CUSTOM_IMAGE="${IMAGE_REPO_DEFAULT}:${rev}"
}

get_service_container_id() {
    compose_exec ps -q "$TARGET_SERVICE" 2>/dev/null | head -n 1 || true
}

wait_for_service_ready() {
    local timeout="$1"
    local elapsed=0
    local cid status health

    log "Waiting up to ${timeout}s for service '${TARGET_SERVICE}' to become ready..."

    while (( elapsed < timeout )); do
        cid="$(get_service_container_id)"
        if [[ -n "$cid" ]]; then
            status="$(docker inspect -f '{{.State.Status}}' "$cid" 2>/dev/null || echo 'unknown')"
            health="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cid" 2>/dev/null || echo 'none')"

            if [[ "$status" == "exited" || "$status" == "dead" ]]; then
                err "Container $cid terminated with status: $status"
                docker logs --tail 40 "$cid" >&2 || true
                return 1
            fi

            if [[ "$status" == "running" ]]; then
                if [[ "$health" == "healthy" ]]; then
                    ok "Container $cid is running and healthy."
                    return 0
                elif [[ "$health" == "unhealthy" ]]; then
                    err "Container $cid reported unhealthy."
                    docker logs --tail 40 "$cid" >&2 || true
                    return 1
                elif [[ "$health" == "none" ]]; then
                    # Fallback liveness probe when container image defines no HEALTHCHECK
                    if docker exec "$cid" sh -c 'curl -fsS -o /dev/null --max-time 2 "http://127.0.0.1:${APP_PORT:-3010}/internal/health"' >/dev/null 2>&1; then
                        ok "Container $cid is running and passed /internal/health check."
                        return 0
                    fi
                fi
            fi
        fi

        sleep 2
        elapsed=$((elapsed + 2))
    done

    err "Timed out after ${timeout}s waiting for '${TARGET_SERVICE}' to become healthy."
    if [[ -n "${cid:-}" ]]; then
        docker logs --tail 40 "$cid" >&2 || true
    fi
    return 1
}

create_backup() {
    local ts="$1"
    local backup_root="${COMPOSE_DIR}/${BACKUP_DIR_NAME}"
    local backup_dir="${backup_root}/${ts}"

    (
        umask 077
        mkdir -p "$backup_root" "$backup_dir"
        chmod 700 "$backup_root" "$backup_dir"

        cp -p "$COMPOSE_FILE" "${backup_dir}/compose.backup.yml"
        chmod 600 "${backup_dir}/compose.backup.yml"

        if [[ -f "${COMPOSE_DIR}/.env" ]]; then
            cp -p "${COMPOSE_DIR}/.env" "${backup_dir}/env.backup"
            chmod 600 "${backup_dir}/env.backup"
        fi
    )

    local prev_yaml_image prev_cid prev_image_id rollback_tag=""
    prev_yaml_image="$(get_service_image_from_yaml "$COMPOSE_FILE" "$TARGET_SERVICE" || true)"
    prev_cid="$(get_service_container_id)"

    if [[ -n "$prev_cid" ]]; then
        prev_image_id="$(docker inspect -f '{{.Image}}' "$prev_cid" 2>/dev/null || true)"
        if [[ -n "$prev_image_id" ]]; then
            rollback_tag="${ROLLBACK_REPO}:${ts}"
            docker tag "$prev_image_id" "$rollback_tag"
            ok "Pinned previous container image as ${rollback_tag}"
        fi
    elif [[ -n "$prev_yaml_image" ]] && docker image inspect "$prev_yaml_image" >/dev/null 2>&1; then
        rollback_tag="${ROLLBACK_REPO}:${ts}"
        docker tag "$prev_yaml_image" "$rollback_tag"
        ok "Pinned previous image '${prev_yaml_image}' as ${rollback_tag}"
    fi

    (
        umask 077
        cat > "${backup_dir}/metadata.env" <<EOF
TIMESTAMP=${ts}
COMPOSE_FILE=${COMPOSE_FILE}
TARGET_SERVICE=${TARGET_SERVICE}
PREV_YAML_IMAGE=${prev_yaml_image}
ROLLBACK_IMAGE_TAG=${rollback_tag}
EOF
        chmod 600 "${backup_dir}/metadata.env"
    )

    CREATED_BACKUP_DIR="$backup_dir"
}

find_latest_backup() {
    local backup_root="${COMPOSE_DIR}/${BACKUP_DIR_NAME}"
    if [[ -n "$ROLLBACK_BACKUP" ]]; then
        [[ -d "$ROLLBACK_BACKUP" ]] || die "Specified backup directory not found: $ROLLBACK_BACKUP"
        printf '%s\n' "$ROLLBACK_BACKUP"
        return 0
    fi
    [[ -d "$backup_root" ]] || die "No backup directory found at ${backup_root}."
    local latest
    latest="$(find "$backup_root" -mindepth 1 -maxdepth 1 -type d | sort | tail -n 1)"
    [[ -n "$latest" ]] || die "No backups found inside ${backup_root}."
    printf '%s\n' "$latest"
}

perform_rollback() {
    local backup_dir="$1"
    local meta_file="${backup_dir}/metadata.env"
    local backup_compose="${backup_dir}/compose.backup.yml"

    [[ -f "$meta_file" ]] || die "Backup metadata missing: $meta_file"
    [[ -f "$backup_compose" ]] || die "Backup compose file missing: $backup_compose"

    local PREV_YAML_IMAGE="" ROLLBACK_IMAGE_TAG=""
    # Parse only expected keys without executing arbitrary shell code
    while IFS='=' read -r key val; do
        case "$key" in
            PREV_YAML_IMAGE)    PREV_YAML_IMAGE="$val" ;;
            ROLLBACK_IMAGE_TAG) ROLLBACK_IMAGE_TAG="$val" ;;
        esac
    done < "$meta_file"

    log "Rolling back service '${TARGET_SERVICE}' using backup: ${backup_dir}"

    if [[ "$DRY_RUN" -eq 1 ]]; then
        log "[DRY-RUN] Would restore ${backup_compose} -> ${COMPOSE_FILE}"
        if [[ -n "$ROLLBACK_IMAGE_TAG" ]]; then
            log "[DRY-RUN] Would ensure previous image ${ROLLBACK_IMAGE_TAG} is available"
        fi
        log "[DRY-RUN] Would validate Compose config and run: ${COMPOSE_CMD[*]} --project-directory ${COMPOSE_DIR} -f ${COMPOSE_FILE} up -d --no-deps --force-recreate ${TARGET_SERVICE}"
        return 0
    fi

    # If the original YAML image tag is missing locally, re-tag our pinned rollback image back to it
    if [[ -n "$ROLLBACK_IMAGE_TAG" && -n "$PREV_YAML_IMAGE" ]]; then
        if ! docker image inspect "$PREV_YAML_IMAGE" >/dev/null 2>&1; then
            if docker image inspect "$ROLLBACK_IMAGE_TAG" >/dev/null 2>&1; then
                docker tag "$ROLLBACK_IMAGE_TAG" "$PREV_YAML_IMAGE"
                ok "Restored image tag ${PREV_YAML_IMAGE} from ${ROLLBACK_IMAGE_TAG}"
            fi
        fi
    fi

    local restore_candidate
    restore_candidate="$(mktemp "${COMPOSE_DIR}/.compose-rollback.XXXXXX.yml")"
    TEMP_FILES+=("$restore_candidate")
    cp -p "$backup_compose" "$restore_candidate"

    # If original YAML image still doesn't exist locally but rollback tag does, point restored compose to rollback tag
    if [[ -n "$PREV_YAML_IMAGE" && -n "$ROLLBACK_IMAGE_TAG" ]]; then
        if ! docker image inspect "$PREV_YAML_IMAGE" >/dev/null 2>&1 && docker image inspect "$ROLLBACK_IMAGE_TAG" >/dev/null 2>&1; then
            update_service_image_in_yaml "$backup_compose" "$restore_candidate" "$TARGET_SERVICE" "$ROLLBACK_IMAGE_TAG"
        fi
    fi

    "${COMPOSE_CMD[@]}" --project-directory "$COMPOSE_DIR" -f "$restore_candidate" config -q \
        || die "Rollback Compose file failed validation: $restore_candidate"

    mv "$restore_candidate" "$COMPOSE_FILE"
    ok "Restored Compose file: ${COMPOSE_FILE}"

    compose_exec up -d --no-deps --force-recreate "$TARGET_SERVICE"
    wait_for_service_ready "$HEALTH_TIMEOUT" || die "Rollback completed but service '${TARGET_SERVICE}' did not pass readiness checks!"
    ok "Rollback succeeded and service '${TARGET_SERVICE}' is healthy."
}

main() {
    parse_args "$@"

    require_cmd docker
    require_cmd python3
    detect_compose_cmd
    resolve_compose_target
    resolve_target_service

    log "Compose file : ${COMPOSE_FILE}"
    log "Target service: ${TARGET_SERVICE}"

    # Pre-flight validation of existing Compose configuration
    compose_exec config -q || die "Current Compose configuration in ${COMPOSE_FILE} is invalid. Aborting."
    ok "Existing Compose configuration is valid."

    if [[ "$ROLLBACK_MODE" -eq 1 ]]; then
        local backup_dir
        backup_dir="$(find_latest_backup)"
        perform_rollback "$backup_dir"
        exit 0
    fi

    [[ -f "${SOURCE_DIR}/Dockerfile" ]] || die "Dockerfile not found in source directory: ${SOURCE_DIR}"
    determine_target_image_tag

    local current_yaml_image
    current_yaml_image="$(get_service_image_from_yaml "$COMPOSE_FILE" "$TARGET_SERVICE" || echo '<unset>')"

    log "Source dir    : ${SOURCE_DIR}"
    log "Current image : ${current_yaml_image}"
    log "Target image  : ${CUSTOM_IMAGE}"

    # Prepare candidate updated Compose file and validate before touching anything
    local candidate_compose
    candidate_compose="$(mktemp "${COMPOSE_DIR}/.compose-candidate.XXXXXX.yml")"
    TEMP_FILES+=("$candidate_compose")
    cp -p "$COMPOSE_FILE" "$candidate_compose"
    update_service_image_in_yaml "$COMPOSE_FILE" "$candidate_compose" "$TARGET_SERVICE" "$CUSTOM_IMAGE"

    "${COMPOSE_CMD[@]}" --project-directory "$COMPOSE_DIR" -f "$candidate_compose" config -q \
        || die "Updated Compose configuration failed validation. Original file untouched."
    ok "Updated Compose candidate validated cleanly."

    if [[ "$DRY_RUN" -eq 1 ]]; then
        log "[DRY-RUN] Validation passed. Planned actions (not executed):"
        log "  1. Create 0700/0600 backup of ${COMPOSE_FILE} (and .env if present) under ${COMPOSE_DIR}/${BACKUP_DIR_NAME}/<timestamp>/"
        log "  2. Pin previous running image to ${ROLLBACK_REPO}:<timestamp>"
        log "  3. Build Docker image '${CUSTOM_IMAGE}' from ${SOURCE_DIR}/Dockerfile"
        log "  4. Atomically update ONLY '${TARGET_SERVICE}' image in ${COMPOSE_FILE} -> ${CUSTOM_IMAGE}"
        log "  5. Recreate ONLY '${TARGET_SERVICE}': ${COMPOSE_CMD[*]} --project-directory ${COMPOSE_DIR} -f ${COMPOSE_FILE} up -d --no-deps --force-recreate ${TARGET_SERVICE}"
        log "  6. Verify readiness (timeout ${HEALTH_TIMEOUT}s); auto-rollback on failure"
        exit 0
    fi

    local ts backup_dir
    ts="$(date -u '+%Y%m%dT%H%M%SZ')"
    CREATED_BACKUP_DIR=""
    create_backup "$ts"
    backup_dir="$CREATED_BACKUP_DIR"
    ok "Backup created at ${backup_dir} (mode 0700/0600)"

    log "Building Docker image ${CUSTOM_IMAGE} from ${SOURCE_DIR}..."
    local build_args=(build -t "$CUSTOM_IMAGE" -f "${SOURCE_DIR}/Dockerfile")
    [[ "$NO_CACHE" -eq 1 ]] && build_args+=(--no-cache)
    build_args+=("$SOURCE_DIR")
    docker "${build_args[@]}" || die "Docker image build failed. Original service and config remain untouched."
    ok "Built image ${CUSTOM_IMAGE}"

    mv "$candidate_compose" "$COMPOSE_FILE"
    ok "Updated ${COMPOSE_FILE} (service '${TARGET_SERVICE}' -> ${CUSTOM_IMAGE})"

    log "Recreating ONLY service '${TARGET_SERVICE}' (--no-deps)..."
    if ! compose_exec up -d --no-deps --force-recreate "$TARGET_SERVICE" || ! wait_for_service_ready "$HEALTH_TIMEOUT"; then
        warn "Update failed for '${TARGET_SERVICE}'. Initiating automatic rollback..."
        perform_rollback "$backup_dir"
        die "Update failed and was automatically rolled back to previous state."
    fi

    ok "Update complete! Service '${TARGET_SERVICE}' is running ${CUSTOM_IMAGE}."
    log "To manually roll back later, run:"
    log "  $0 --path \"${COMPOSE_FILE}\" --service \"${TARGET_SERVICE}\" --rollback \"${backup_dir}\""
}

main "$@"
