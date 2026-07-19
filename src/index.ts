import { app, BrowserWindow } from 'electron';
import * as path from 'path';
import { getLlmConfig } from './llm';
import { SKILLS_STORE } from './skills';
import { registerSkillHandlers } from './skill-handlers';
import { registerChatHandlers } from './chat-handlers';

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1100,
    height: 750,
    show: false,
    backgroundColor: '#0f1419',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  win.webContents.on('did-fail-load', (_event, code, desc, url) => {
    console.error(`[window] failed to load ${url}: ${code} ${desc}`);
  });

  const uiPath = path.join(__dirname, '..', 'renderer', 'index.html');
  void win.loadFile(uiPath);
}

app.whenReady().then(async () => {
  const llm = getLlmConfig();
  console.log(
    `[llm] provider=${llm.provider}` +
      (llm.provider === 'ollama'
        ? ` model=${llm.ollamaModel} host=${llm.ollamaHost}`
        : ` model=${llm.anthropicModel}`),
  );

  if (llm.provider === 'ollama') {
    try {
      const ping = await fetch(`${llm.ollamaHost}/api/tags`);
      if (!ping.ok) {
        console.warn(`[llm] Ollama reachable but returned HTTP ${ping.status}`);
      } else {
        console.log('[llm] Ollama is reachable — Anthropic SDK will not be used');
      }
    } catch (err) {
      console.warn(
        `[llm] Cannot reach Ollama at ${llm.ollamaHost}. Start Ollama and ensure model "${llm.ollamaModel}" is pulled.`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  await SKILLS_STORE.reload();
  registerSkillHandlers();
  registerChatHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
