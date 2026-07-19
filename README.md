# Files Browser Agent

An **Electron** desktop agent that discovers local **Agent Skills** (`SKILL.md`) and exposes them to an LLM through a progressive-disclosure **tool-calling** pattern (`activate_skill`).

Instead of shipping every skill’s full instructions in the system prompt, the agent only advertises skill **names** and **descriptions**. When a request matches a skill, the model (or app bridge) activates it and loads the full markdown body into context.

This workspace is configured to run entirely **locally with Ollama** (`llama3.2`) — no Anthropic API key is required for day-to-day use.

---

## Key Learning Objectives

| Objective | What you practice |
| --- | --- |
| **Skill discovery** | Scan `~/.file-browser-agent/skills`, find folders that contain `SKILL.md`, parse frontmatter (`name`, `description`) and keep the full markdown as `body`. |
| **Progressive disclosure** | Keep the tool description light (`getBulletList()`), then load full instructions only when needed (`getByName(name)`). |
| **Tool calling** | Expose `activate_skill` so any LLM with tool-calling (or a compatible local bridge) can request specialized instructions on demand. |
| **Desktop IPC** | Wire Electron main ↔ preload ↔ renderer so the chat UI can list skills and talk to the configured LLM provider. |
| **Local LLM routing** | Prefer Ollama over a remote Anthropic endpoint via `.env`, while keeping an Anthropic path available if needed. |

---

## Prerequisites

- **Node.js** 18+ (recommended: current LTS)
- **npm**
- **Ollama** installed and running locally ([https://ollama.com](https://ollama.com))
- Optional: Anthropic API key only if you switch `LLM_PROVIDER` to `anthropic`

---

## Installation

From the project root:

```bash
npm install
node node_modules/electron/install.js
```

> **Note (Windows):** If your global npm registry points at a private CodeArtifact host and `npm install` fails with `E401`, this repo includes a local `.npmrc` that forces `https://registry.npmjs.org/`.

### Create the local skills directory

Skills live **outside** the repo, under the user profile:

| OS | Path |
| --- | --- |
| Windows | `C:\Users\<username>\.file-browser-agent\skills` |
| macOS / Linux | `~/.file-browser-agent/skills` |

PowerShell:

```powershell
mkdir "$env:USERPROFILE\.file-browser-agent\skills"
```

Bash:

```bash
mkdir -p ~/.file-browser-agent/skills
```

---

## Local LLM Configuration (Ollama)

This project was adapted to run against a **local Ollama** instance instead of the remote Anthropic API.

1. Install Ollama and pull the model:

```bash
ollama pull llama3.2
```

2. Ensure the Ollama service is running (default host below).

3. Create a `.env` file in the **project root** (same folder as `package.json`):

```env
LLM_PROVIDER=ollama
OLLAMA_MODEL=llama3.2
OLLAMA_HOST=http://127.0.0.1:11434
```

When `LLM_PROVIDER=ollama`, `src/llm.ts` sends chat requests to:

`POST http://127.0.0.1:11434/api/chat`

using model `llama3.2`. The Anthropic SDK is **not** required for that path.

To use Anthropic instead:

```env
LLM_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-sonnet-4-20250514
```

---

## Running the App

```bash
npm start
```

This compiles TypeScript (`tsc`) and launches Electron.

You should see:

- A chat UI (`renderer/`)
- Status chip like `Ollama · llama3.2 · http://127.0.0.1:11434`
- A **Skills** sidebar populated from `SKILLS_STORE`

Main-process log on startup:

```text
[llm] provider=ollama model=llama3.2 host=http://127.0.0.1:11434
```

---

## Agent Skills System

### Discovery (`src/skills.ts`)

On startup the store reloads via:

```ts
await SKILLS_STORE.reload();
```

`loadSkills()` / `reload()`:

1. Reads `SKILLS_ROOT` → `~/.file-browser-agent/skills`
2. Iterates subdirectories
3. Loads each `SKILL.md`
4. Parses YAML frontmatter for `name` and `description`
5. Stores `{ name, description, body, dir }` in memory

Important helpers:

- `SKILLS_STORE.getList()` — name + description (UI / IPC)
- `SKILLS_STORE.getBulletList()` — markdown bullets for the tool description
- `SKILLS_STORE.getByName(name)` — full skill including `body`

### Tool Calling (`src/agent-tools.ts`)

`activate_skill` is registered as a tool:

- **Description** includes `SKILLS_STORE.getBulletList()` so the model knows what exists
- **`run({ name })`** calls `SKILLS_STORE.getByName(name)` and returns the full instructions

### IPC (`src/skill-handlers.ts`)

```ts
ipcMain.handle('skill:list', () => SKILLS_STORE.getList());
```

### Chat bridge (`src/chat-handlers.ts`)

The renderer sends messages through `chat:send`. The main process:

1. Builds a system prompt that lists available skills
2. Optionally activates a matching skill and injects its body
3. Calls `chat()` which routes to Ollama (or Anthropic)

---

## Creating a Skill

Example already used in this workspace:

`~/.file-browser-agent/skills/code-expert/SKILL.md`

```md
---
name: Code Expert
description: Use this skill when the user asks to analyze, refactor, or write advanced TypeScript or Python code.
---

# Instructions for Code Expert Skill
- Always ensure all variables are strongly typed.
- Add descriptive JSDoc comments to every function.
- Prefer clean functional programming patterns.
```

Layout:

```text
~/.file-browser-agent/skills/
  └── code-expert/
      └── SKILL.md
```

Restart the app (or trigger a store reload) after adding skills.

---

## Project Structure

```text
.
├── .env                 # LLM provider config (not committed)
├── package.json
├── tsconfig.json
├── renderer/            # Static chat UI (no Vite/dev server required)
│   ├── index.html
│   ├── styles.css
│   └── renderer.js
└── src/
    ├── index.ts         # Electron main entry — reload skills, create window
    ├── llm.ts           # Ollama / Anthropic provider routing
    ├── skills.ts        # Discovery + SkillsStore
    ├── agent-tools.ts   # activate_skill tool
    ├── skill-handlers.ts
    ├── chat-handlers.ts
    └── preload.ts       # Secure bridge to the renderer
```

Build output goes to `dist/`. Electron loads `dist/index.js` and the preload script from `dist/preload.js`.

---

## Architecture Overview

```text
┌─────────────────────┐     IPC      ┌──────────────────────────┐
│  renderer (chat UI) │ ◄──────────► │  Electron main process   │
│  preload bridge     │              │  skills / chat / llm     │
└─────────────────────┘              └────────────┬─────────────┘
                                                  │
                         ┌────────────────────────┼────────────────────────┐
                         ▼                        ▼                        ▼
              ~/.file-browser-agent/skills   Ollama :11434          Anthropic API
                   SKILL.md files            (default)              (optional)
```

---

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Window shows only a blank / placeholder page | Confirm you rebuilt after UI changes (`npm start`) and that `renderer/index.html` exists |
| Status shows init / preload errors | Ensure `dist/preload.js` was emitted and `webPreferences.preload` points to it |
| Chat fails talking to the model | Is Ollama running? Is `llama3.2` pulled? Is `OLLAMA_HOST` correct? |
| No skills in the sidebar | Create `SKILL.md` under `~/.file-browser-agent/skills/<name>/` and restart |
| `npm install` auth errors | Use the project `.npmrc` public registry, or fix your global CodeArtifact token |

Quick Ollama health check:

```bash
curl http://127.0.0.1:11434/api/tags
```

---

## Scripts

| Script | Description |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run build` | Compile TypeScript → `dist/` |
| `npm start` | Build + launch Electron |
| `npm run dev` | Compile once + launch Electron |

---

## Application Preview

![Application Preview](./renderer/image/1.png)

---

## License

Educational / coursework project — use and adapt as needed for learning Agent Skills, tool calling, and local LLM integration.
