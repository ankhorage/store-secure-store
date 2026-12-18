import * as SecureStore from 'expo-secure-store';

import type {
  LocalStoreError,
  LocalStoreErrorCode,
  LocalStoreResult,
  ProtectedStorePort,
} from '@ankhorage/store';

import type { SecureStoreAdapterOptions } from '../../../types/secureStore.js';

type StoreFailureCode = Exclude<LocalStoreErrorCode, 'unavailable'>;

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
  const identity = [options.appId, options.accountId, options.namespace].map(encodeComponent);
  const authenticated = options.authentication === 'required';
  const secureStoreOptions: SecureStore.SecureStoreOptions = {
    // Authenticated and unauthenticated entries must not share a service: Expo keys them differently.
    keychainService: ['ankhorage', 'v1', authenticated ? 'auth' : 'open', ...identity].join('.'),
    // Entries stay out of device-to-device backup migration and are readable only while unlocked.
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    requireAuthentication: authenticated,
    ...(authenticated && options.authenticationPrompt !== undefined
      ? { authenticationPrompt: options.authenticationPrompt }
      : {}),
  };
  const supported = !authenticated || canAuthenticate();

  const run = async <TValue>(
    code: StoreFailureCode,
    action: (key: string) => Promise<TValue>,
    key: string,
  ): Promise<LocalStoreResult<TValue>> => {
    // Removal needs no device authentication, so it stays attempted against the identical protected
    // service even when authentication is unsupported; reads and writes must never be downgraded.
    if (!supported && code !== 'remove_failed') {
      return failure('unavailable', 'Authenticated protected storage is unsupported.');
    }
    if (key === '') return failure(code, 'Protected storage keys must not be empty.');
    try {
      if (!(await SecureStore.isAvailableAsync())) {
        return failure('unavailable', 'Protected storage is unavailable on this platform.');
      }
      return { data: await action(encodeComponent(key)), ok: true };
    } catch (error) {
      return failure(code, describeFailure(code, error));
    }
  };

  return {
    protection: {
      atRest: 'platform-protected',
      authentication: !authenticated ? 'not-required' : supported ? 'required' : 'unsupported',
    },
    read: (key) =>
      run(
        'read_failed',
        async (name) => (await SecureStore.getItemAsync(name, secureStoreOptions)) ?? undefined,
        key,
      ),
    remove: (key) =>
      run('remove_failed', (name) => SecureStore.deleteItemAsync(name, secureStoreOptions), key),
    write: (key, value) =>
      run('write_failed', (name) => SecureStore.setItemAsync(name, value, secureStoreOptions), key),
  };
}

/** Refuse an incomplete scope so app and account isolation can never silently collapse. */
function assertIdentity(options: SecureStoreAdapterOptions): void {
  if ([options.accountId, options.appId, options.namespace].includes('')) {
    throw new TypeError('appId, accountId and namespace must be non-empty.');
  }
}

/** Report whether the device can authenticate; platforms without SecureStore support cannot. */
function canAuthenticate(): boolean {
  try {
    return SecureStore.canUseBiometricAuthentication();
  } catch {
    return false;
  }
}

/** Build a normalized failure result that carries no stored value or provider detail. */
function failure(code: LocalStoreErrorCode, message: string): LocalStoreResult<never> {
  const error: LocalStoreError = { code, message };

  return { error, ok: false };
}

/** Describe a failed operation, preserving user cancellation without exposing native messages. */
function describeFailure(code: StoreFailureCode, error: unknown): string {
  const operation = code.replace('_failed', '');
  const cancelled = error instanceof Error && /cancel/iu.test(error.message);

  return cancelled
    ? `Protected storage ${operation} was cancelled by the user.`
    : `Protected storage ${operation} failed.`;
}

/**
 * Encode one identity or key component into the characters SecureStore accepts.
 *
 * Only letters, digits and `-` pass through. Every other UTF-16 unit becomes `_` plus four hex
 * digits, so components are injective and `.` can safely separate them.
 */
function encodeComponent(component: string): string {
  return component
    .split('')
    .map((unit) =>
      /[A-Za-z0-9-]/u.test(unit) ? unit : `_${unit.charCodeAt(0).toString(16).padStart(4, '0')}`,
    )
    .join('');
}
