import { matchScore } from './match-score.js';

describe('matchScore', () => {
  it('is 0 without overlap or without job skills', () => {
    expect(matchScore(['react'], ['go'])).toBe(0);
    expect(matchScore([], ['react'])).toBe(0);
  });

  it('scales with coverage of the job skills', () => {
    expect(matchScore(['react', 'typescript', 'css', 'figma'], ['react'])).toBe(
      55,
    );
    expect(
      matchScore(
        ['react', 'typescript', 'css', 'figma'],
        ['react', 'typescript', 'css'],
      ),
    ).toBe(84);
    expect(
      matchScore(['react', 'typescript'], ['react', 'typescript', 'go']),
    ).toBe(99);
  });
});
