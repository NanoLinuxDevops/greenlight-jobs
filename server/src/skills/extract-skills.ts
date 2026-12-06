import { SKILL_CATALOG } from './skill-catalog.js';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

// Alias boundaries allow symbols like "." and "/" inside skills (node.js, ci/cd) but not adjacent word chars.
const MATCHERS = Object.entries(SKILL_CATALOG).map(([skill, aliases]) => ({
  skill,
  pattern: new RegExp(
    `(?<![\\w])(?:${aliases.map(escape).join('|')})(?![\\w])`,
    'i',
  ),
}));

export function extractSkills(text: string): string[] {
  return MATCHERS.filter(({ pattern }) => pattern.test(text)).map(
    ({ skill }) => skill,
  );
}

export const skillKey = (skill: string) => skill.trim().toLowerCase();
