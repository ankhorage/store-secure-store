/** Explicit app, account and authentication scope of one protected Expo SecureStore adapter. */
export interface SecureStoreAdapterOptions {
  /** Identifies the account; entries of other accounts are never addressed. */
  readonly accountId: string;
  /** Identifies the owning application; entries of other applications are never addressed. */
  readonly appId: string;
  /**
   * Declares whether every access must be authenticated by the device.
   * `required` is never downgraded: without device support the store refuses every operation.
   */
  readonly authentication: 'not-required' | 'required';
  /** Names the key namespace owned by one consumer, for example a session or unlock secret. */
  readonly namespace: string;
  /** The message shown by the platform while authentication is requested. */
  readonly authenticationPrompt?: string;
}

/** Explicit app and namespace scope of credential-free protected metadata. */
export interface AppSecureStoreAdapterOptions {
  /** Identifies the owning application; entries of other applications are never addressed. */
  readonly appId: string;
  /** Names the app metadata namespace, for example the opted-in account selector. */
  readonly namespace: string;
}
