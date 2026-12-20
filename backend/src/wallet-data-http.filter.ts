import { Catch } from '@nestjs/common';
import { DomainHttpFilter } from './domain-http.filter';
import { WalletDataError } from './models/wallet.model';

// Preserve the shared data-read responses without changing unrelated import errors.
@Catch(WalletDataError)
export class WalletDataHttpFilter extends DomainHttpFilter {}
