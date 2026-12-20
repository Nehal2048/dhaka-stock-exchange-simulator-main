import { DomainError } from '../../domain-error';

export interface ProfileChanges {
  name?: string;
  firstName?: string;
  lastName?: string;
  phone?: string | null;
  location?: string;
}
export type ProfileFields = Partial<
  Record<'name' | 'first_name' | 'last_name' | 'location', string>
> & { phone?: string | null };
function text(
  value: unknown,
  label: string,
  max: number,
  allowEmpty = true,
): string {
  if (typeof value !== 'string')
    throw new DomainError('invalidInput', `${label} must be text`);
  const normalized = value.trim();
  if ((!allowEmpty && !normalized) || [...normalized].length > max)
    throw new DomainError('invalidInput',
      `${label} must be ${allowEmpty ? 'at most' : 'between 1 and'} ${max} characters`,
    );
  return normalized;
}
export function displayName(value: unknown): string {
  return text(value, 'Name', 100, false);
}
export function phoneNumber(value: unknown): string | null {
  if (value === null || value === '') return null;
  const normalized = text(value, 'Phone', 16);
  if (!normalized) return null;
  if (!/^(\+?88)?01[3-9]\d{8}$/.test(normalized))
    throw new DomainError('invalidInput', 'Enter a valid Bangladeshi mobile number');
  return normalized;
}
export function profileFields(input: unknown): ProfileFields {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new DomainError('invalidInput', 'Profile changes must be an object');
  const values = input as Record<string, unknown>;
  const result: ProfileFields = {};
  for (const [key, column, max] of [
    ['name', 'name', 100],
    ['firstName', 'first_name', 60],
    ['lastName', 'last_name', 60],
    ['location', 'location', 120],
  ] as const) {
    if (Object.hasOwn(values, key) && values[key] !== undefined)
      result[column] = text(values[key], key, max, key !== 'name');
  }
  if (Object.hasOwn(values, 'phone') && values.phone !== undefined)
    result.phone = phoneNumber(values.phone);
  if (!Object.keys(result).length)
    throw new DomainError('invalidInput', 'No editable fields supplied');
  return result;
}
export function combineProfileNames(
  fields: ProfileFields,
  current: { first_name?: unknown; last_name?: unknown } = {},
): void {
  if (fields.first_name === undefined && fields.last_name === undefined) return;
  const first =
    fields.first_name ?? text(current.first_name ?? '', 'First name', 60);
  const last =
    fields.last_name ?? text(current.last_name ?? '', 'Last name', 60);
  const combined = `${first} ${last}`.trim();
  if ([...combined].length > 100)
    throw new DomainError('invalidInput',
      'First and last names together must be at most 100 characters',
    );
  fields.first_name = first;
  fields.last_name = last;
  // Existing legacy-only accounts can clear split-name fields without erasing name.
  if (combined) fields.name = combined;
}
