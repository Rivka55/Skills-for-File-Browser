import { contextBridge, ipcRenderer } from 'electron';

export type ChatMessage = {
  role: 'user' | 'assistant' | 'system';
  content: string;
};

export type LlmInfo = {
  provider: string;
  model: string;
  host?: string;
};

export type SkillInfo = {
  name: string;
  description: string;
};

const api = {
  getLlmInfo: (): Promise<LlmInfo> => ipcRenderer.invoke('llm:info'),
  listSkills: (): Promise<SkillInfo[]> => ipcRenderer.invoke('skill:list'),
  sendChat: (
    messages: ChatMessage[],
  ): Promise<{ ok: true; reply: string } | { ok: false; error: string }> =>
    ipcRenderer.invoke('chat:send', messages),
};

contextBridge.exposeInMainWorld('fileBrowserAgent', api);

export type FileBrowserAgentApi = typeof api;
