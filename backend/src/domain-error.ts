export type DomainErrorCode =
  | 'invalidInput'
  | 'unauthenticated'
  | 'forbidden'
  | 'notFound'
  | 'conflict'
  | 'unavailable';

export class DomainError extends Error {
  constructor(readonly code: DomainErrorCode, readonly detail?: string) {
    super(detail ?? code);
    this.name = 'DomainError';
  }
}
