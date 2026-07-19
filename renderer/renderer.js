/* global fileBrowserAgent */

const messagesEl = document.getElementById('messages');
const skillsListEl = document.getElementById('skills-list');
const statusEl = document.getElementById('status');
const formEl = document.getElementById('chat-form');
const promptEl = document.getElementById('prompt');
const sendBtn = document.getElementById('send');
const errorEl = document.getElementById('error');

/** @type {{ role: 'user' | 'assistant'; content: string }[]} */
const history = [];

function showError(message) {
  if (!errorEl) return;
  if (!message) {
    errorEl.hidden = true;
    errorEl.textContent = '';
    return;
  }
  errorEl.hidden = false;
  errorEl.textContent = message;
}

function appendBubble(role, content) {
  if (!messagesEl) return;
  const bubble = document.createElement('div');
  bubble.className = `bubble ${role}`;
  bubble.textContent = content;
  messagesEl.appendChild(bubble);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

async function bootstrap() {
  if (!window.fileBrowserAgent) {
    statusEl.textContent = 'Preload API missing';
    statusEl.classList.add('error');
    showError('Preload bridge failed. Rebuild and restart the app.');
    return;
  }

  try {
    const info = await window.fileBrowserAgent.getLlmInfo();
    const label =
      info.provider === 'ollama'
        ? `Ollama · ${info.model} · ${info.host}`
        : `${info.provider} · ${info.model}`;
    statusEl.textContent = label;
    statusEl.classList.add('ready');

    const skills = await window.fileBrowserAgent.listSkills();
    skillsListEl.innerHTML = '';
    if (!skills.length) {
      const empty = document.createElement('li');
      empty.innerHTML =
        '<strong>No skills</strong><span>Add SKILL.md under ~/.file-browser-agent/skills</span>';
      skillsListEl.appendChild(empty);
    } else {
      for (const skill of skills) {
        const li = document.createElement('li');
        li.innerHTML = `<strong></strong><span></span>`;
        li.querySelector('strong').textContent = skill.name;
        li.querySelector('span').textContent = skill.description;
        skillsListEl.appendChild(li);
      }
    }

    appendBubble(
      'system',
      'Chat is ready. Messages go to your local Ollama model — no Anthropic API key needed.',
    );
  } catch (err) {
    statusEl.textContent = 'Init failed';
    statusEl.classList.add('error');
    showError(err instanceof Error ? err.message : String(err));
  }
}

formEl.addEventListener('submit', async (event) => {
  event.preventDefault();
  showError('');

  const text = promptEl.value.trim();
  if (!text || sendBtn.disabled) return;

  promptEl.value = '';
  history.push({ role: 'user', content: text });
  appendBubble('user', text);

  sendBtn.disabled = true;
  promptEl.disabled = true;

  try {
    const result = await window.fileBrowserAgent.sendChat(history);
    if (!result.ok) {
      showError(result.error);
      appendBubble('system', `Error: ${result.error}`);
      return;
    }
    history.push({ role: 'assistant', content: result.reply });
    appendBubble('assistant', result.reply);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    showError(message);
    appendBubble('system', `Error: ${message}`);
  } finally {
    sendBtn.disabled = false;
    promptEl.disabled = false;
    promptEl.focus();
  }
});

promptEl.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    formEl.requestSubmit();
  }
});

bootstrap();
