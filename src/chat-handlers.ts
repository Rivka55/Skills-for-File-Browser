import { ipcMain } from 'electron';
import { chat, getLlmConfig, type ChatMessage } from './llm';
import { SKILLS_STORE } from './skills';
import { activate_skill } from './agent-tools';

function buildSystemPrompt(): string {
  const skills = SKILLS_STORE.getBulletList();
  return [
    'You are a helpful file-browser agent assistant running locally via Ollama.',
    'Be concise and practical.',
    '',
    'Agent Skills are available. When a request matches a skill description, follow that skill closely.',
    'Available skills:',
    skills,
  ].join('\n');
}

async function maybeActivateMatchingSkill(userText: string): Promise<string | null> {
  const skills = SKILLS_STORE.listAvailable();
  const lower = userText.toLowerCase();

  for (const skill of skills) {
    const haystack = `${skill.name} ${skill.description}`.toLowerCase();
    const keywords = haystack
      .split(/[^a-z0-9]+/i)
      .filter((w) => w.length > 4);

    const matched = keywords.some((word) => lower.includes(word));
    if (!matched) continue;

    const result = await activate_skill.run({ name: skill.name });
    if (
      result &&
      typeof result === 'object' &&
      'status' in result &&
      (result as { status: string }).status === 'ok' &&
      'data' in result
    ) {
      const data = (result as unknown as {
        data: { instructions?: string; name?: string };
      }).data;
      return [
        `Activated skill: ${data.name ?? skill.name}`,
        '',
        data.instructions ?? skill.body,
      ].join('\n');
    }
  }

  return null;
}

export function registerChatHandlers(): void {
  ipcMain.handle('llm:info', () => {
    const config = getLlmConfig();
    if (config.provider === 'ollama') {
      return {
        provider: 'ollama',
        model: config.ollamaModel,
        host: config.ollamaHost,
      };
    }
    return {
      provider: 'anthropic',
      model: config.anthropicModel,
    };
  });

  ipcMain.handle('chat:send', async (_event, messages: ChatMessage[]) => {
    try {
      if (!Array.isArray(messages) || messages.length === 0) {
        return { ok: false, error: 'No messages provided.' };
      }

      const lastUser = [...messages].reverse().find((m) => m.role === 'user');
      const skillContext = lastUser
        ? await maybeActivateMatchingSkill(lastUser.content)
        : null;

      const systemParts = [buildSystemPrompt()];
      if (skillContext) {
        systemParts.push('', '--- Active skill instructions ---', skillContext);
      }

      const payload: ChatMessage[] = [
        { role: 'system', content: systemParts.join('\n') },
        ...messages.filter((m) => m.role === 'user' || m.role === 'assistant'),
      ];

      const reply = await chat(payload);
      return { ok: true, reply: reply || '(empty response from model)' };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[chat:send]', message);
      return { ok: false, error: message };
    }
  });
}
