import * as path from 'path';
import * as dotenv from 'dotenv';

/** Load project-root `.env` (works from both `src/` and compiled `dist/`). */
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

export type LlmConfig = {
  provider: 'ollama' | 'anthropic';
  ollamaHost: string;
  ollamaModel: string;
  anthropicModel: string;
};

export function getLlmConfig(): LlmConfig {
  const provider = (process.env.LLM_PROVIDER || 'ollama').toLowerCase();
  return {
    provider: provider === 'anthropic' ? 'anthropic' : 'ollama',
    ollamaHost: (process.env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/$/, ''),
    ollamaModel: process.env.OLLAMA_MODEL || 'llama3.2',
    anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-20250514',
  };
}

/**
 * Send a chat completion via the configured provider.
 * Default path is local Ollama — no Anthropic API key required.
 */
export async function chat(messages: ChatMessage[]): Promise<string> {
  const config = getLlmConfig();

  if (config.provider === 'ollama') {
    return chatWithOllama(config, messages);
  }

  return chatWithAnthropic(config, messages);
}

async function chatWithOllama(config: LlmConfig, messages: ChatMessage[]): Promise<string> {
  const response = await fetch(`${config.ollamaHost}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: config.ollamaModel,
      messages,
      stream: false,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Ollama request failed (${response.status}): ${body}`);
  }

  const data = (await response.json()) as {
    message?: { content?: string };
  };

  return data.message?.content ?? '';
}

async function chatWithAnthropic(config: LlmConfig, messages: ChatMessage[]): Promise<string> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic();

  const system = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n');

  const nonSystem = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

  const result = await client.messages.create({
    model: config.anthropicModel,
    max_tokens: 4096,
    system: system || undefined,
    messages: nonSystem,
  });

  const text = result.content
    .filter((block) => block.type === 'text')
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('');

  return text;
}
