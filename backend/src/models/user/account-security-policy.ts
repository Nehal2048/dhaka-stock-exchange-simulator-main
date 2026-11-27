export type MfaRequirement = 'optional' | 'required' | 'invalid';
export function parseMfaRequirement(
  setting: string | undefined,
): MfaRequirement {
  if (setting === undefined || setting === 'false') return 'optional';
  if (setting === 'true') return 'required';
  return 'invalid';
}
// Invalid settings fail closed; they never silently disable account safeguards.
export function mandatoryMfa(
  role: string,
  setting: string | undefined,
): boolean {
  return role !== 'user' || parseMfaRequirement(setting) !== 'optional';
}
