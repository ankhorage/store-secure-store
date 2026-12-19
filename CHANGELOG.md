# @ankhorage/store-secure-store

## 0.2.0

### Minor Changes

- 40709a0: Add an explicit app-scoped platform-protected store for credential-free bootstrap metadata.

## 0.1.0

### Minor Changes

- 03258fa: Add the native protected store adapter backed by Expo SecureStore with explicit authentication protection, normalized failures, and app/account isolation. Removal still reaches the protected keychain service when device authentication is no longer available.

### Patch Changes

- e3b4bb3: Declare the React and React Native peer dependency ranges required by Expo SDK 58 and expose the `react-native` export condition.
