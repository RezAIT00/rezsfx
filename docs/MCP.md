# Use Rez SFX as an MCP server

Rez SFX uses the Model Context Protocol over stdio. Any client that can start a local stdio server can use it. An audio-capable client can play previews. If your client only displays text, paste a sound ID into the [live sound browser](https://rezait00.github.io/rezsfx/) to hear the clip.

## Automatic audio direction

[Audio Director](DIRECTOR.md) adds `plan_audio` and `export_audio_scene`. Set the root to the game you want inspected. The director reads supported source files under that root and can create sibling copies alongside them.

Pass `timeline` as an object with `duration` and `events` to either tool to [rehearse real gameplay](DIRECTOR.md#rehearse-a-gameplay-recording). Inspect `bankOnly` in the plan. If true, connect the generated takes to the existing mixer. A bank export leaves the game entry untouched.

## Optional agent instructions

Download [rezsfx-skill.zip](https://github.com/RezAIT00/rezsfx/releases/download/v1.3.0/rezsfx-skill.zip) and extract its `rezsfx` folder into a skills directory supported by your agent. For example, a project using `.agents/skills/` should now contain `.agents/skills/rezsfx/SKILL.md`. The [instructions](../skills/rezsfx/SKILL.md) help the agent identify events, select takes, handle repetition and check its work. They can also use the CLI without MCP.

## Desktop extension

Download [rezsfx.mcpb](https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx.mcpb) and open it in a host that accepts local Node-based MCP bundles. Choose an existing project directory for exports. The bundle includes its Node dependencies. It is distributed directly by the project, unsigned. If your host requires a signed extension or uses a different format, use its normal stdio configuration below.

## Stdio in a client

Install Node.js 20 or newer. Merge this entry into the client's MCP configuration and replace `/absolute/path/to/game` with your project folder. This pins the server version so future releases do not change an existing project.

```json
{
  "mcpServers": {
    "rezsfx": {
      "command": "npx",
      "args": [
        "--yes",
        "https://github.com/RezAIT00/rezsfx/releases/download/v1.3.0/rezsfx.tgz",
        "mcp",
        "--output-root",
        "/absolute/path/to/game"
      ]
    }
  }
}
```

If the host has separate command and argument fields, copy them individually. Some Windows clients need a real executable in place of a command shim. Install in the project, then configure `node` as below. Use forward slashes or escaped backslashes in Windows JSON.

```sh
npm install https://github.com/RezAIT00/rezsfx/releases/download/v1.3.0/rezsfx.tgz
```

```json
{
  "mcpServers": {
    "rezsfx": {
      "command": "node",
      "args": [
        "C:/Projects/Game/node_modules/rezsfx/bin/rezsfx.mjs",
        "mcp",
        "--output-root",
        "C:/Projects/Game"
      ]
    }
  }
}
```

For an **offline runtime**, use `rezsfx-offline.tgz` in the project installation command or point `node` to the repository's absolute `bin/rezsfx.mjs` path after `npm ci --ignore-scripts`. Installation normally needs network access to fetch dependencies.

## Check the connection

Reload the MCP client. Ask it to list the kits, find a CC0 thruster loop and preview the first result as WAV. It should find `orbit-thruster`. A server started directly in a terminal will wait silently for MCP requests. Use `rezsfx stats` for a human-readable check.

| Tool | Example arguments | Result |
| --- | --- | --- |
| `library_stats` | `{}` | Pack IDs, licenses, categories, counts and total indexed audio bytes |
| `plan_audio` | `{"entry":"index.html","scene":"spaceship"}` | Proposed hooks, sources, edits, existing sound and unresolved actions. No writes. |
| `export_audio_scene` | `{"scene":"rainy tavern","useModel":true}` | Automatic score, player, instrumented game copy, audition, WAVs and credits. Optional host sampling for unresolved names. |
| `sound_kits` | `{"id":"spaceship"}` | Event names, take IDs and playback rules. Omit the ID to list kits. |
| `search_sounds` | `{"query":"footsteps on gravel","license":"CC0-1.0","maxMs":650,"limit":4}` | Ranked results, matched terms and total |
| `similar_sounds` | `{"id":"orbit-deck-1","limit":4}` | Other takes ranked by acoustics and labels |
| `sound_info` | `{"id":"orbit-thruster"}` | Duration, provenance, format, measurements, loop flag and digest |
| `preview_sound` | `{"id":"orbit-thruster","startMs":250,"lengthMs":1500,"format":"wav"}` | Text metadata and an MCP audio block |
| `export_sounds` | `{"ids":["orbit-deck-1","orbit-deck-2"],"format":"wav","folder":"assets/deck"}` | Files, manifest and credits |
| `export_kit` | `{"id":"trail","folder":"assets/trail"}` | Playable takes, event map and credits |
| `export_mix` | `{"name":"gate","layers":[{"id":"orbit-airlock-open"},{"id":"orbit-ok","atMs":960,"gainDb":-5}]}` | Stereo WAV, edit manifest and credits |

Search accepts `category`, `pack`, `loop`, `license`, `minMs`, `maxMs`, `limit` (1 to 50, default 12) and `offset`. Similarity accepts `license`, `loop`, `limit`, `offset` and `across` for cross-category matches. Use exact IDs from results. MCP returns structured content plus a JSON text representation. If `isError` is set, inspect `error.message` before retrying.

## Audio and files

- A small preview normally returns its native Ogg Vorbis or WAV. Clips above 1,000,000 bytes, explicit WAV requests and timed excerpts return PCM WAV previews, up to six seconds by default. Set `lengthMs` for up to eight seconds. Export for the full-resolution file.
- Export between 1 and 50 distinct IDs per batch. Original format is the default for `export_sounds`. Kits default to WAV. The [mix reference](USAGE.md) covers timing and the 30-second render limit.
- Only tools beginning with `export_` write to disk. Set one trusted root at server launch. Existing files, traversal and links in subdirectories are rejected. The director writes new script and entry siblings in addition to its relative asset folder. Use a new final folder name for another take. Local processes modifying files concurrently can race these checks.
- When explicitly enabled with `useModel: true`, sampling asks the MCP host to classify unresolved action names using a style label and a list of kit events. No source text, filenames or raw scene description are included in that request.
- The small distribution searches locally. Preview and export can request the chosen audio from `raw.githubusercontent.com` under the versioned repository path. The host can see the requested path. The server verifies each file and keeps up to 32 MiB of recent downloads in memory. It sends no project files, search text or audio to a model or third-party sound service.
- The full installation reads the local bank. There is no API key, telemetry endpoint or HTTP listener. Your MCP host controls what it sends to its model.

Keep the [credits](../SOURCES.md) with exported assets. If the client cannot actually audition audio, provide the file for a person to review.
