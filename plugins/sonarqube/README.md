# sonarqube

Connects Claude Code to a SonarQube Server through the official
[SonarQube MCP Server](https://docs.sonarsource.com/sonarqube-mcp-server) by SonarSource.
Claude can then answer questions such as "why did the quality gate fail on pull request 838?"
by reading the issues itself, without you copying them from the Sonar web page.

## How it works

1. Claude Code starts the server as a Docker container (`sonarsource/sonarqube-mcp`) when a
   session starts.
2. The container calls your SonarQube Server's web API with your personal user token.
3. Claude gets tools for issues, quality gates, measures, rules, duplications, coverage and
   security hotspots.

## Needs

- **Docker** running on the machine (the server runs as a container).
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

- The image is not pulled again on every start. To update it: `docker pull sonarsource/sonarqube-mcp`.
- The server sends anonymous usage data to SonarSource unless `TELEMETRY_DISABLED=true` is set.
