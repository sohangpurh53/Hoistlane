<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/hoistlane/public/logo-dark.svg" />
    <img src="apps/hoistlane/public/logo.svg" alt="Hoistlane" width="360" />
  </picture>
  <p><strong>Self-hosted PaaS with multi-domain routing.</strong></p>
</div>
<br />

https://github.com/user-attachments/assets/6c02183a-4f93-48c5-8cb3-343187b35368


Hoistlane is a free, self-hostable Platform as a Service (PaaS) that simplifies the deployment and management of applications, databases, and servers. It runs on your own VPS on top of Docker and Traefik.

## Built on Dokploy

Hoistlane is built on [Dokploy](https://github.com/Dokploy/dokploy) and extends it with multiple root domain support and other improvements. Like Dokploy, it is licensed under the [Apache License 2.0](LICENSE.MD).

Hoistlane is an independent project and is not affiliated with or endorsed by Dokploy Technology, Inc.

## Features

- **Multiple Root Domains**: Register several root domains per organization (Settings > Domains), check their DNS, pick a default for generated and template domains, and give each service just a subdomain on the root domain you choose. Preview deployments can use a wildcard on any registered root domain.
- **Applications**: Deploy any type of application (Node.js, PHP, Python, Go, Ruby, etc.) using Nixpacks, Railpack, Heroku or Paketo Buildpacks, a Dockerfile, or as a static site.
- **Git & Image Sources**: Deploy from GitHub, GitLab, Bitbucket, Gitea, any Git repository, a Docker image, or a drag-and-drop upload, with automatic deploys on push.
- **Preview Deployments**: Get an isolated preview deployment for every GitHub pull request.
- **Rollbacks**: Roll back an application to a previous deployment in one click.
- **Databases**: Create and manage PostgreSQL, MySQL, MariaDB, MongoDB, Redis, and libSQL databases.
- **Backups**: Schedule backups of databases, Docker volumes, and Hoistlane itself to S3-compatible destinations, with optional encryption and restore.
- **Docker Compose**: Native support for Docker Compose and Docker Swarm stacks.
- **Templates**: Deploy open-source templates (Plausible, Pocketbase, Cal.com, etc.) with a single click. Templates are currently loaded from `templates.dokploy.com`, Dokploy's online template service; self-hosting the template catalog is possible later.
- **AI Assistant**: Describe what you want to run and get a ready-to-deploy setup, or let AI analyze your logs, using your own AI provider.
- **Domains & HTTPS**: Route traffic with Traefik, with automatic Let's Encrypt certificates, custom certificates, redirects, basic auth, and middlewares.
- **DNS Providers**: Manage DNS records in Cloudflare, Route 53, OVH, Porkbun, and Infomaniak from the dashboard.
- **Projects & Environments**: Organize services into projects with separate environments (production, staging, etc.), and duplicate, export, or import them.
- **Environment Variables & Secrets**: Shared project and environment variables encrypted at rest, with secrets pulled from external secret managers.
- **Volumes, Ports & Networks**: Manage mounts, published ports, and custom Docker networks for every service.
- **Schedules**: Run cron jobs inside your applications, compose services, or directly on your servers.
- **Monitoring**: Monitor CPU, memory, storage, and network usage for every resource, plus Traefik request logs.
- **Docker Management**: Manage containers, images, and volumes, browse their files, and open a web terminal into any container.
- **Notifications**: Get notified about deployments, backups, and server events via Slack, Discord, Telegram, Email, Resend, Gotify, Ntfy, Pushover, Mattermost, Microsoft Teams, Lark, or a custom webhook.
- **Multi Server**: Deploy to remote servers, offload builds to dedicated build servers, and move services between servers.
- **Multi Node**: Scale applications across multiple nodes using Docker Swarm.
- **API**: Manage everything through the REST API (OpenAPI spec in [`openapi.json`](openapi.json), API keys from the dashboard).

## Installation

Requirements: a fresh Ubuntu or Debian server with at least 2 GB of RAM, and ports 80, 443 and 3000 free.

Install with the published image (`ghcr.io/sohangpurh53/hoistlane:latest`):

```bash
curl -fsSL https://raw.githubusercontent.com/sohangpurh53/Hoistlane/main/scripts/install.sh -o install.sh
sudo bash install.sh
```

Or build the image from source on the server (needs about 4 GB of RAM for the build):

```bash
git clone https://github.com/sohangpurh53/Hoistlane.git
sudo bash Hoistlane/scripts/install.sh --build Hoistlane
```

The script installs Docker if needed, enables Docker Swarm, generates the database password and auth secret as Docker secrets, and starts Hoistlane, PostgreSQL and Traefik. Then open `http://<server-ip>:3000` to create the admin account.

If the server has no swap, the script also creates a 4 GB swap file (with `vm.swappiness=10`) so a build that briefly needs more RAM slows down instead of crashing. It skips this when disk space is low or the system doesn't allow swap. Set the size with `sudo SWAP_SIZE=2G bash install.sh`, or turn it off with `SWAP_SIZE=0`. Remote servers get the same swap step during setup; turn it off with the "Create Swap" switch in the server form.

The script and the remote server setup also cap Docker container logs at 3 files of 10 MB each by adding `log-driver`/`log-opts` to `/etc/docker/daemon.json` (merged into an existing file, never replacing your settings). Docker is restarted only when no containers are running; otherwise the limits apply after the next Docker restart.

New installs start Hoistlane's own PostgreSQL with small-server settings (`shared_buffers=64MB`, `max_connections=60`, `effective_cache_size=256MB`); existing installs keep their settings.

For a local development setup, see the [Contributing Guide](CONTRIBUTING.md).

## Security hardening

Older installs may still use the built-in default database password and auth secret. Hoistlane logs a deprecation warning at startup when that happens. To fix it, store the secrets as Docker secrets and point Hoistlane at them:

- `POSTGRES_PASSWORD_FILE`: path to a file containing the PostgreSQL password (the `hoistlane-postgres` service must use the same password).
- `BETTER_AUTH_SECRET_FILE`: path to a file containing a random auth secret. After rotating it, re-encrypt existing 2FA secrets with `apps/hoistlane/scripts/migrate-auth-secret.ts`.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Contributing

Check out the [Contributing Guide](CONTRIBUTING.md). Questions and bug reports go to [GitHub Issues](https://github.com/sohangpurh53/Hoistlane/issues).

## Credits

Hoistlane is based on [Dokploy](https://github.com/Dokploy/dokploy) by Dokploy Technology, Inc., licensed under the Apache License 2.0. See [NOTICE](NOTICE).

## License

[Apache License 2.0](LICENSE.MD).
