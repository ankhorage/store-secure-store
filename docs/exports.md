# Public API

## AppSecureStoreAdapterOptions

Kind: `type`
Module: `src/types/secureStore.ts`
Source: `src/types/secureStore.ts:19:1`

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| appId | property | `string` | yes |  |
| namespace | property | `string` | yes |  |

## createAppSecureStore

Kind: `function`
Module: `src/features/secure-storage/adapters/createAppSecureStore.ts`
Source: `src/features/secure-storage/adapters/createAppSecureStore.ts:16:1`

Create the platform-protected app metadata store used before an account scope is known.

This non-prompting store is exclusively for credential-free app metadata such as an opted-in
account selector. It is neither an authentication assertion nor an app lock, and must never
contain credentials. Its reserved app service namespace cannot overlap any account-scoped
SecureStore service, including when callers use identical arbitrary identifiers.

### Signatures

- `(options: AppSecureStoreAdapterOptions) => ProtectedStorePort`
  - options: `AppSecureStoreAdapterOptions`
  - returns: `ProtectedStorePort`

## createSecureStore

Kind: `function`
Module: `src/features/secure-storage/adapters/createSecureStore.ts`
Source: `src/features/secure-storage/adapters/createSecureStore.ts:29:1`

Create the native protected store that persists small sensitive values in Expo SecureStore.

Every entry is scoped to the explicit app, account and namespace, and is kept out of
device-to-device backup migration. With `authentication: 'required'` the store passes
`requireAuthentication` to Expo SecureStore (SDK 58), whose semantics are platform specific. On
Android every read, write and update is authenticated. On iOS the device authenticates only when
an existing entry is read or updated: the first write of a new entry is not authenticated. A key
invalidated by the platform, for example after a biometric change, reads as missing because
SecureStore does not distinguish it. Where the device cannot authenticate the store declares
`unsupported` and refuses reads and writes as `unavailable` instead of downgrading.

Removal never prompts for authentication. It still reaches the entry in the identical protected
keychain service when the device can no longer authenticate, for example at logout or account
switch after biometrics were disabled, and it does not weaken any protection parameter. Native
failures are normalized without values or native details, and platform value-size limits surface
as `write_failed`. Web has no SecureStore equivalent and reports `unavailable`.

The consuming app owns the Expo config plugin and native configuration, including the Face ID
usage description. This adapter provides neither an app lock nor biometric prompt orchestration.

### Signatures

- `(options: SecureStoreAdapterOptions) => ProtectedStorePort`
  - options: `SecureStoreAdapterOptions`
  - returns: `ProtectedStorePort`

## SecureStoreAdapterOptions

Kind: `type`
Module: `src/types/secureStore.ts`
Source: `src/types/secureStore.ts:2:1`

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| accountId | property | `string` | yes |  |
| appId | property | `string` | yes |  |
| authentication | property | `"not-required" \| "required"` | yes |  |
| authenticationPrompt | property | `string \| undefined` | no |  |
| namespace | property | `string` | yes |  |
