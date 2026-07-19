import { SKILLS_STORE } from './skills';

/** Placeholder work directory used by the broader agent framework. */
export let workDir = process.cwd();

/** Framework helpers — placeholders matching the assignment starter pattern. */
export function start(message: string): { status: 'started'; message: string } {
  return { status: 'started', message };
}

export function ok(data: unknown): { status: 'ok'; data: unknown } {
  return { status: 'ok', data };
}

export function fail(error: string): { status: 'error'; error: string } {
  return { status: 'error', error };
}

type BetaToolInputSchema = {
  type: 'object';
  properties: Record<string, unknown>;
  required?: string[];
};

type BetaToolDefinition = {
  name: string;
  description: string;
  input_schema: BetaToolInputSchema;
  run: (input: Record<string, unknown>) => Promise<unknown> | unknown;
};

/**
 * Placeholder matching the assignment's `betaTool` helper.
 * In the full app this would register with the Anthropic tool-use loop.
 */
export function betaTool(def: BetaToolDefinition): BetaToolDefinition {
  return def;
}

function buildActivateSkillDescription(): string {
  return `Activate a skill by name to load its full instructions into context.

Available skills:
${SKILLS_STORE.getBulletList()}

Call this tool when a user's request matches a skill's description.`;
}

/**
 * activate_skill — progressive disclosure tool from the assignment starter.
 * Lists available skills via SKILLS_STORE.getBulletList(); loads body via getByName.
 */
export const activate_skill: BetaToolDefinition = betaTool({
  name: 'activate_skill',
  get description() {
    return buildActivateSkillDescription();
  },
  input_schema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'The name of the skill to activate (from the list above).',
      },
    },
    required: ['name'],
  },
  async run({ name }) {
    start(`Activating skill: ${name}`);

    if (typeof name !== 'string' || !name.trim()) {
      return fail('Skill name is required.');
    }

    const skill = SKILLS_STORE.getByName(name.trim());
    if (!skill) {
      return fail(
        `Unknown skill "${name}". Available:\n${SKILLS_STORE.getBulletList()}`,
      );
    }

    return ok({
      name: skill.name,
      description: skill.description,
      instructions: skill.body,
      directory: skill.dir,
      workDir,
    });
  },
});

export const agentTools = [activate_skill];
