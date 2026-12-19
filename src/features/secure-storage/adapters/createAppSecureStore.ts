import type { ProtectedStorePort } from '@ankhorage/store';

import type { AppSecureStoreAdapterOptions } from '../../../types/secureStore.js';
import { encodeSecureStoreComponent } from '../utils/encodeSecureStoreComponent.js';

import { createProtectedSecureStore } from './createProtectedSecureStore.js';

/***
 * Create the platform-protected app metadata store used before an account scope is known.
 *
 * This non-prompting store is exclusively for credential-free app metadata such as an opted-in
 * account selector. It is neither an authentication assertion nor an app lock, and must never
 * contain credentials. Its reserved app service namespace cannot overlap any account-scoped
 * SecureStore service, including when callers use identical arbitrary identifiers.
 */
export function createAppSecureStore(options: AppSecureStoreAdapterOptions): ProtectedStorePort {
  assertAppIdentity(options);
  const identity = [options.appId, options.namespace].map(encodeSecureStoreComponent);

  return createProtectedSecureStore({
    authentication: 'not-required',
    keychainService: ['ankhorage', 'v1', 'app', ...identity].join('.'),
  });
}

/** Refuse an incomplete app scope so app and namespace isolation can never silently collapse. */
function assertAppIdentity(options: AppSecureStoreAdapterOptions): void {
  if ([options.appId, options.namespace].includes('')) {
    throw new TypeError('appId and namespace must be non-empty.');
  }
}
