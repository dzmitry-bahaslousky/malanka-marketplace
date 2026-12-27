# sonarqube

Connects Claude Code to a SonarQube Server through the official
[SonarQube MCP Server](https://docs.sonarsource.com/sonarqube-mcp-server) by SonarSource.
Claude can then answer questions such as "why did the quality gate fail on pull request 838?"
by reading the issues itself, without you copying them from the Sonar web page.

## How it works

1. When a session starts, Claude Code runs `scripts/start.sh`.
2. If **Java 21 or later** is installed, the script runs the server as a local Java process.
   It takes the server's jar out of the official image `sonarsource/sonarqube-mcp` once and
   keeps it in `~/.cache/sonarqube-mcp/`. A local process uses this machine's network, VPNs
   included.
3. Without Java it runs the same image as a Docker container. Docker Desktop runs containers in
   its own VM, which may not see a VPN that runs inside WSL or Linux; the server then fails with
   "connection refused". Install Java 21+ in that case.
4. The server calls your SonarQube Server's web API with your personal user token, and Claude
   gets tools for issues, quality gates, measures, rules, duplications, coverage and security
   hotspots.

## Needs

- **Docker**, at least for the first start (to get the image).
- **Java 21+** (recommended), so the server runs on this machine's network.
- **SonarQube Server 2025.1** (Community Build 25.1) or later. The server checks this at start.
- **Network access** from the container to the server (for example a VPN, if the server is
  private).
- **A user token**: in SonarQube, open My Account > Security > Generate Tokens and pick
  *User token*. Project, global and scoped tokens do not work.

## Install

```
/plugin install sonarqube@malanka-marketplace
```

Claude Code asks for the settings below. The token is stored as a secret, not in plain
settings.

| Setting | What it is |
|---|---|
| `url` | Server address, for example `http://sonar.example.com:9000` |
| `token` | Your user token |
| `read_only` | Default **on**: only tools that read. Turn off to let Claude mark issues as false positive or accepted |

## Notes

- The first start downloads the image (about 570 MB) and can take longer than Claude Code waits
  (30 s). If the server shows as failed, run `/mcp` and reconnect it once the download is done.
- The image is not pulled again on every start. To update: `docker pull sonarsource/sonarqube-mcp`;
  the next start copies the new jar.
- SonarQube Server 2026.3+ can also host the MCP server itself at `<server>/mcp` (an admin
  installs it); then no local server is needed. Not used here yet.
- The server sends anonymous usage data to SonarSource unless `TELEMETRY_DISABLED=true` is set.

## In Codex

Works in Codex as well. Settings go to `~/.config/malanka-marketplace/sonarqube.json`, see [Codex](../../README.md#codex). `url` and `token` are required; make the file readable for you alone (`chmod 600`).
