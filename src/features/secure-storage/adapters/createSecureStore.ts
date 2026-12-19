import type { ProtectedStorePort } from '@ankhorage/store';

import type { SecureStoreAdapterOptions } from '../../../types/secureStore.js';
import { encodeSecureStoreComponent } from '../utils/encodeSecureStoreComponent.js';

import { createProtectedSecureStore } from './createProtectedSecureStore.js';

/***
 * Create the native protected store that persists small sensitive values in Expo SecureStore.
 *
 * Every entry is scoped to the explicit app, account and namespace, and is kept out of
 * device-to-device backup migration. With `authentication: 'required'` the store passes
 * `requireAuthentication` to Expo SecureStore (SDK 58), whose semantics are platform specific. On
 * Android every read, write and update is authenticated. On iOS the device authenticates only when
 * an existing entry is read or updated: the first write of a new entry is not authenticated. A key
 * invalidated by the platform, for example after a biometric change, reads as missing because
 * SecureStore does not distinguish it. Where the device cannot authenticate the store declares
 * `unsupported` and refuses reads and writes as `unavailable` instead of downgrading.
 *
 * Removal never prompts for authentication. It still reaches the entry in the identical protected
 * keychain service when the device can no longer authenticate, for example at logout or account
 * switch after biometrics were disabled, and it does not weaken any protection parameter. Native
 * failures are normalized without values or native details, and platform value-size limits surface
 * as `write_failed`. Web has no SecureStore equivalent and reports `unavailable`.
 *
 * The consuming app owns the Expo config plugin and native configuration, including the Face ID
 * usage description. This adapter provides neither an app lock nor biometric prompt orchestration.
 */
export function createSecureStore(options: SecureStoreAdapterOptions): ProtectedStorePort {
  assertIdentity(options);
  const identity = [options.appId, options.accountId, options.namespace].map(
    encodeSecureStoreComponent,
  );
  const authenticated = options.authentication === 'required';

  return createProtectedSecureStore({
    authentication: options.authentication,
    ...(options.authenticationPrompt !== undefined
      ? { authenticationPrompt: options.authenticationPrompt }
      : {}),
    // Authenticated and unauthenticated account entries must not share a service.
    keychainService: ['ankhorage', 'v1', authenticated ? 'auth' : 'open', ...identity].join('.'),
  });
}

/** Refuse an incomplete scope so app and account isolation can never silently collapse. */
function assertIdentity(options: SecureStoreAdapterOptions): void {
  if ([options.accountId, options.appId, options.namespace].includes('')) {
    throw new TypeError('appId, accountId and namespace must be non-empty.');
  }
}
