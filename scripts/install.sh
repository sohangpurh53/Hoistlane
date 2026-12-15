#!/usr/bin/env bash
# Hoistlane installer for a fresh Ubuntu/Debian server.
#
#   sudo bash install.sh                      # pull the published image
#   sudo bash install.sh --build /path/to/src # build the image from a source checkout
#
# Running it again on an installed server updates Hoistlane to the new image.
#
# Environment overrides: HOISTLANE_IMAGE, ADVERTISE_ADDR, TRAEFIK_VERSION,
# SWAP_SIZE (swap file created when the server has none; default 4G, 0 turns it off).
# Docker container logs are capped at 3 files of 10 MB in /etc/docker/daemon.json.
set -euo pipefail

HOISTLANE_IMAGE="${HOISTLANE_IMAGE:-ghcr.io/sohangpurh53/hoistlane:latest}"
TRAEFIK_VERSION="${TRAEFIK_VERSION:-3.8.0}"
SWAP_SIZE="${SWAP_SIZE:-4G}"
BUILD_SRC=""

while [ $# -gt 0 ]; do
	case "$1" in
	--build)
		BUILD_SRC="$(cd "${2:?--build needs a source directory}" && pwd)"
		shift 2
		;;
	*)
		echo "Unknown option: $1" >&2
		exit 1
		;;
	esac
done

if [ "$(id -u)" -ne 0 ]; then
	echo "Run this script as root (sudo bash install.sh)." >&2
	exit 1
fi

# Keep in sync with setupSwap() in packages/server/src/setup/server-setup.ts.
hoistlane_setup_swap() {
	local size="${1:-}"
	local swap_file="${SWAP_FILE:-/swapfile}"
	local sudo_cmd="${SUDO_CMD:-}"
	local amount unit size_mb free_mb needed_mb
	amount="${size%[GgMm]}"
	unit="${size#"$amount"}"
	case "$amount" in
	"" | *[!0-9]*)
		echo "Swap: invalid size '$size' (use for example 4G or 512M), skipping."
		return 0
		;;
	esac
	case "$unit" in
	G | g) size_mb=$((amount * 1024)) ;;
	M | m) size_mb=$amount ;;
	*)
		if [ "$amount" != "0" ]; then
			echo "Swap: invalid size '$size' (use for example 4G or 512M), skipping."
			return 0
		fi
		size_mb=0
		;;
	esac
	if [ "$size_mb" -eq 0 ]; then
		echo "Swap: turned off, skipping."
		return 0
	fi
	if ! command -v swapon >/dev/null 2>&1 || ! command -v fallocate >/dev/null 2>&1 || ! command -v mkswap >/dev/null 2>&1; then
		echo "Swap: swapon, mkswap or fallocate is missing, skipping."
		return 0
	fi
	if [ -n "$(swapon --show=NAME --noheadings 2>/dev/null || true)" ]; then
		echo "Swap: already enabled, skipping."
		return 0
	fi
	free_mb="$(df -Pm "$(dirname "$swap_file")" 2>/dev/null | awk 'NR==2 {print $4}' || true)"
	case "$free_mb" in
	"" | *[!0-9]*)
		echo "Swap: could not read free disk space, skipping."
		return 0
		;;
	esac
	needed_mb=$((size_mb + 2048))
	if [ "$free_mb" -lt "$needed_mb" ]; then
		echo "Swap: not enough free disk (needs $needed_mb MB, has $free_mb MB), skipping."
		return 0
	fi
	if [ -e "$swap_file" ]; then
		echo "Swap: $swap_file already exists, skipping."
		return 0
	fi
	if ! $sudo_cmd fallocate -l "${size_mb}M" "$swap_file" 2>/dev/null; then
		$sudo_cmd rm -f "$swap_file" 2>/dev/null || true
		echo "Swap: could not create $swap_file, skipping."
		return 0
	fi
	if ! $sudo_cmd chmod 600 "$swap_file" || ! $sudo_cmd mkswap "$swap_file" >/dev/null 2>&1 || ! $sudo_cmd swapon "$swap_file" 2>/dev/null; then
		$sudo_cmd rm -f "$swap_file" 2>/dev/null || true
		echo "Swap: this system does not allow swap, skipping."
		return 0
	fi
	if ! grep -qs "^$swap_file " /etc/fstab; then
		echo "$swap_file none swap sw 0 0" | $sudo_cmd tee -a /etc/fstab >/dev/null ||
			echo "Swap: could not add $swap_file to /etc/fstab, so it stays off after a reboot."
	fi
	echo "vm.swappiness=10" | $sudo_cmd tee /etc/sysctl.d/99-hoistlane.conf >/dev/null || true
	$sudo_cmd sysctl -q -w vm.swappiness=10 >/dev/null 2>&1 || true
	echo "Swap: created $size at $swap_file (vm.swappiness=10)."
}

# Keep in sync with setupDockerLogRotation() in packages/server/src/setup/server-setup.ts.
hoistlane_setup_docker_logs() {
	local daemon_json="${DOCKER_DAEMON_JSON:-/etc/docker/daemon.json}"
	local sudo_cmd="${SUDO_CMD:-}"
	local merge_filter='(.["log-driver"] //= "json-file") | if .["log-driver"] == "json-file" then .["log-opts"] = ({"max-size": "10m", "max-file": "3"} + (.["log-opts"] // {})) else . end'
	local current="" merged="" had_file=false i=0
	if [ -e "$daemon_json" ]; then
		had_file=true
		if ! current="$($sudo_cmd cat "$daemon_json")"; then
			echo "Docker logs: could not read $daemon_json, skipping."
			return 0
		fi
	fi
	if [ -z "$(echo "$current" | tr -d '[:space:]')" ]; then
		merged='{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}'
	else
		if ! command -v jq >/dev/null 2>&1; then
			echo "Docker logs: jq is needed to update the existing $daemon_json, skipping."
			return 0
		fi
		if ! echo "$current" | jq -e 'type == "object"' >/dev/null 2>&1; then
			echo "Docker logs: $daemon_json is not a JSON object, skipping."
			return 0
		fi
		merged="$(echo "$current" | jq "$merge_filter")"
		if [ "$(jq -n --argjson a "$current" --argjson b "$merged" '$a == $b')" = "true" ]; then
			echo "Docker logs: already configured in $daemon_json."
			return 0
		fi
	fi
	$sudo_cmd mkdir -p "$(dirname "$daemon_json")" || true
	if [ "$had_file" = true ] && ! $sudo_cmd cp "$daemon_json" "$daemon_json.hoistlane.bak"; then
		echo "Docker logs: could not back up $daemon_json, skipping."
		return 0
	fi
	if ! echo "$merged" | $sudo_cmd tee "$daemon_json" >/dev/null; then
		echo "Docker logs: could not write $daemon_json, skipping."
		return 0
	fi
	if ! command -v docker >/dev/null 2>&1 || ! $sudo_cmd docker info >/dev/null 2>&1; then
		echo "Docker logs: limits saved to $daemon_json; they apply when Docker starts."
		return 0
	fi
	# Restarting Docker stops every container, so only do it while nothing runs yet.
	if [ -n "$($sudo_cmd docker ps -q 2>/dev/null || true)" ]; then
		echo "Docker logs: limits saved to $daemon_json; they apply to containers created after the next Docker restart."
		return 0
	fi
	$sudo_cmd systemctl restart docker >/dev/null 2>&1 || $sudo_cmd service docker restart >/dev/null 2>&1 || true
	until $sudo_cmd docker info >/dev/null 2>&1 || [ "$i" -ge 30 ]; do
		sleep 1
		i=$((i + 1))
	done
	if $sudo_cmd docker info >/dev/null 2>&1; then
		echo "Docker logs: limited to 3 files of 10 MB per container."
		return 0
	fi
	# Docker refuses to start when a setting is also passed as a dockerd flag, so undo our change.
	if [ "$had_file" = true ]; then
		$sudo_cmd mv "$daemon_json.hoistlane.bak" "$daemon_json" || true
	else
		$sudo_cmd rm -f "$daemon_json" || true
	fi
	$sudo_cmd systemctl restart docker >/dev/null 2>&1 || $sudo_cmd service docker restart >/dev/null 2>&1 || true
	i=0
	until $sudo_cmd docker info >/dev/null 2>&1 || [ "$i" -ge 30 ]; do
		sleep 1
		i=$((i + 1))
	done
	echo "Docker logs: Docker did not start with the new $daemon_json, so it was restored. Set log limits by hand."
}

already_installed() {
	command -v docker >/dev/null && docker service inspect hoistlane >/dev/null 2>&1
}

UPGRADE=false
if already_installed; then
	UPGRADE=true
else
	for port in 80 443 3000; do
		if ss -tuln | grep -q ":${port} "; then
			echo "Port ${port} is already in use. Free it before installing Hoistlane." >&2
			exit 1
		fi
	done
fi

ADVERTISE_ADDR="${ADVERTISE_ADDR:-$(ip -4 route get 1.1.1.1 | awk '{for (i = 1; i <= NF; i++) if ($i == "src") print $(i + 1)}')}"
if [ -z "$ADVERTISE_ADDR" ]; then
	echo "Could not detect the server's IP. Set ADVERTISE_ADDR and run again." >&2
	exit 1
fi

hoistlane_setup_swap "$SWAP_SIZE"

if ! command -v docker >/dev/null; then
	curl -fsSL https://get.docker.com | sh
fi

hoistlane_setup_docker_logs

if [ "$(docker info --format '{{.Swarm.LocalNodeState}}')" != "active" ]; then
	docker swarm init --advertise-addr "$ADVERTISE_ADDR"
fi

docker network inspect hoistlane-network >/dev/null 2>&1 ||
	docker network create --driver overlay --attachable hoistlane-network

mkdir -p /etc/hoistlane
chmod 777 /etc/hoistlane

docker secret inspect hoistlane_postgres_password >/dev/null 2>&1 ||
	openssl rand -hex 24 | tr -d '\n' | docker secret create hoistlane_postgres_password -
docker secret inspect hoistlane_auth_secret >/dev/null 2>&1 ||
	openssl rand -hex 32 | tr -d '\n' | docker secret create hoistlane_auth_secret -

if [ -n "$BUILD_SRC" ]; then
	echo "Building ${HOISTLANE_IMAGE} from ${BUILD_SRC} (this takes several minutes)"
	docker build -t "$HOISTLANE_IMAGE" "$BUILD_SRC"
else
	docker pull "$HOISTLANE_IMAGE"
fi

# Sized for a small server, since Hoistlane's own database stays small. Its two
# connection pools open at most 10 connections each, well under max_connections.
docker service inspect hoistlane-postgres >/dev/null 2>&1 ||
	docker service create --name hoistlane-postgres \
		--constraint 'node.role==manager' \
		--network hoistlane-network \
		--secret hoistlane_postgres_password \
		--env POSTGRES_USER=hoistlane \
		--env POSTGRES_DB=hoistlane \
		--env POSTGRES_PASSWORD_FILE=/run/secrets/hoistlane_postgres_password \
		--mount type=volume,source=hoistlane-postgres,target=/var/lib/postgresql/data \
		postgres:16 \
		postgres -c shared_buffers=64MB -c max_connections=60 -c work_mem=4MB \
		-c maintenance_work_mem=32MB -c effective_cache_size=256MB

if [ "$UPGRADE" = true ]; then
	docker service update --force --image "$HOISTLANE_IMAGE" hoistlane
else
	docker service create --name hoistlane \
		--replicas 1 \
		--network hoistlane-network \
		--secret hoistlane_postgres_password \
		--secret hoistlane_auth_secret \
		--env POSTGRES_PASSWORD_FILE=/run/secrets/hoistlane_postgres_password \
		--env BETTER_AUTH_SECRET_FILE=/run/secrets/hoistlane_auth_secret \
		--env ADVERTISE_ADDR="$ADVERTISE_ADDR" \
		--mount type=bind,source=/var/run/docker.sock,target=/var/run/docker.sock \
		--mount type=bind,source=/etc/hoistlane,target=/etc/hoistlane \
		--mount type=volume,source=hoistlane-docker-config,target=/root/.docker \
		--publish published=3000,target=3000,mode=host \
		--update-parallelism 1 --update-order stop-first \
		--constraint 'node.role == manager' \
		"$HOISTLANE_IMAGE"
fi

echo "Waiting for Hoistlane to write its Traefik config"
for _ in $(seq 1 120); do
	[ -f /etc/hoistlane/traefik/traefik.yml ] && break
	sleep 5
done
if [ ! -f /etc/hoistlane/traefik/traefik.yml ]; then
	echo "Hoistlane did not start. Check: docker service logs hoistlane" >&2
	exit 1
fi

docker container inspect hoistlane-traefik >/dev/null 2>&1 ||
	docker run -d --name hoistlane-traefik \
		--network hoistlane-network \
		--restart always \
		-v /etc/hoistlane/traefik/traefik.yml:/etc/traefik/traefik.yml \
		-v /etc/hoistlane/traefik/dynamic:/etc/hoistlane/traefik/dynamic \
		-v /var/run/docker.sock:/var/run/docker.sock \
		-p 80:80/tcp -p 443:443/tcp -p 443:443/udp \
		"traefik:v${TRAEFIK_VERSION}"

PUBLIC_IP="$(curl -fsS -m 5 https://ifconfig.me 2>/dev/null || echo "$ADVERTISE_ADDR")"
echo
if [ "$UPGRADE" = true ]; then
	echo "Hoistlane was updated. Open http://${PUBLIC_IP}:3000 to sign in."
else
	echo "Hoistlane is running. Open http://${PUBLIC_IP}:3000 to create the admin account."
fi
echo "If port 3000 is closed in your firewall, use an SSH tunnel: ssh -L 3000:localhost:3000 <user>@${PUBLIC_IP}"
