import {
  ArgumentsHost, BadRequestException, Catch, ConflictException,
  ForbiddenException, NotFoundException, ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { DomainError, type DomainErrorCode } from './domain-error';

const transportErrors = {
  invalidInput: BadRequestException,
  unauthenticated: UnauthorizedException,
  forbidden: ForbiddenException,
  notFound: NotFoundException,
  conflict: ConflictException,
  unavailable: ServiceUnavailableException,
} satisfies Record<DomainErrorCode, typeof BadRequestException>;

@Catch(DomainError)
export class DomainHttpFilter extends BaseExceptionFilter {
  catch(error: DomainError, host: ArgumentsHost) {
    super.catch(toHttpError(error), host);
  }
}

function toHttpError(error: DomainError) {
  const HttpError = transportErrors[error.code];
  return new HttpError(error.detail);
}

export function rethrowAtHttpBoundary(error: unknown): never {
  throw error instanceof DomainError ? toHttpError(error) : error;
}
