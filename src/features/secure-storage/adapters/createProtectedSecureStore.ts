import * as SecureStore from 'expo-secure-store';

import type {
  LocalStoreError,
  LocalStoreErrorCode,
  LocalStoreResult,
  ProtectedStorePort,
} from '@ankhorage/store';

import { encodeSecureStoreComponent } from '../utils/encodeSecureStoreComponent.js';

interface CreateProtectedSecureStoreOptions {
  readonly authentication: 'not-required' | 'required';
  readonly keychainService: string;
  readonly authenticationPrompt?: string;
}

type StoreFailureCode = Exclude<LocalStoreErrorCode, 'unavailable'>;

/*** Create one Expo SecureStore-backed protected store for a pre-composed service namespace. */
export function createProtectedSecureStore(
  options: CreateProtectedSecureStoreOptions,
): ProtectedStorePort {
  const authenticated = options.authentication === 'required';
  const secureStoreOptions: SecureStore.SecureStoreOptions = {
    keychainService: options.keychainService,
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
      return { data: await action(encodeSecureStoreComponent(key)), ok: true };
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
