/**
 * Resume-to-job match score in [0, 100] from skill overlap.
 * Coverage of the job's skills dominates; any overlap starts at a floor so partial fits still rank.
 */
export function matchScore(
  jobSkillKeys: readonly string[],
  resumeSkillKeys: readonly string[],
): number {
  if (jobSkillKeys.length === 0) return 0;
  const resume = new Set(resumeSkillKeys);
  const overlap = jobSkillKeys.filter((k) => resume.has(k)).length;
  if (overlap === 0) return 0;
  return Math.round(40 + 59 * (overlap / jobSkillKeys.length));
}
