import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';

export const SKILLS_ROOT = path.join(os.homedir(), '.file-browser-agent', 'skills');

export interface Skill {
  name: string;
  description: string;
  body: string;
  dir: string;
}

function parseFrontmatter(content: string): { name?: string; description?: string } {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) {
    return {};
  }

  const meta: { name?: string; description?: string } = {};
  for (const line of match[1].split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trim().replace(/^["']|["']$/g, '');
    if (key === 'name' || key === 'description') {
      meta[key] = value;
    }
  }
  return meta;
}

export async function loadSkills(): Promise<Skill[]> {
  const skills: Skill[] = [];

  let entries: string[];
  try {
    entries = await fs.readdir(SKILLS_ROOT);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      return skills;
    }
    throw err;
  }

  for (const entry of entries) {
    const skillDir = path.join(SKILLS_ROOT, entry);
    let stat;
    try {
      stat = await fs.stat(skillDir);
    } catch {
      continue;
    }
    if (!stat.isDirectory()) continue;

    const skillPath = path.join(skillDir, 'SKILL.md');
    let content: string;
    try {
      content = await fs.readFile(skillPath, 'utf8');
    } catch {
      continue;
    }

    const meta = parseFrontmatter(content);
    const name = meta.name || entry;
    const description = meta.description || '';
    skills.push({
      name,
      description,
      body: content,
      dir: skillDir,
    });
  }

  return skills;
}

class SkillsStoreImpl {
  private skills: Skill[] = [];

  async reload(): Promise<void> {
    this.skills = await loadSkills();
  }

  getList(): Array<{ name: string; description: string }> {
    return this.skills.map(({ name, description }) => ({ name, description }));
  }

  getBulletList(): string {
    if (this.skills.length === 0) {
      return '(no skills installed)';
    }
    return this.skills
      .map((s) => `- **${s.name}**: ${s.description}`)
      .join('\n');
  }

  getByName(name: string): Skill | undefined {
    return this.skills.find((s) => s.name === name);
  }

  listAvailable(): Skill[] {
    return [...this.skills];
  }
}

export const SKILLS_STORE = new SkillsStoreImpl();
export const SkillsStore = SKILLS_STORE;
