import { extractSkills } from './extract-skills.js';

describe('extractSkills', () => {
  it('finds canonical skills from aliases, case-insensitively', () => {
    const text =
      'Built ReactJS apps in TypeScript with a Postgres backend on NodeJS; set up CI/CD.';
    expect(extractSkills(text)).toEqual(
      expect.arrayContaining([
        'React',
        'TypeScript',
        'PostgreSQL',
        'Node.js',
        'CI/CD',
      ]),
    );
  });

  it('does not match aliases inside other words', () => {
    // "ts" in "products", "node" in "nodes"? -> "nodes" must not match, "react" in "reactive" must not match
    expect(extractSkills('Shipped products with reactive nodes')).toEqual([]);
  });

  it('distinguishes React Native from React', () => {
    expect(extractSkills('Senior React Native developer')).toEqual([
      'React',
      'React Native',
    ]);
  });
});
