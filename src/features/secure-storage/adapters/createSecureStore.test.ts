import { beforeEach, expect, mock, test } from 'bun:test';

interface Call {
  readonly key: string;
  readonly options: Record<string, unknown>;
}

const state = {
  available: true,
  biometrics: true,
  failure: undefined as Error | undefined,
  items: new Map<string, string>(),
  calls: [] as Call[],
};

const scoped = (key: string, options: Record<string, unknown>) =>
  `${String(options.keychainService)}/${key}`;

const guard = () => {
  if (state.failure !== undefined) throw state.failure;
};

void mock.module('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
  canUseBiometricAuthentication: () => state.biometrics,
  deleteItemAsync: (key: string, options: Record<string, unknown>) => {
    guard();
    state.calls.push({ key, options });
    state.items.delete(scoped(key, options));
    return Promise.resolve();
  },
  getItemAsync: (key: string, options: Record<string, unknown>) => {
    guard();
    state.calls.push({ key, options });
    return Promise.resolve(state.items.get(scoped(key, options)) ?? null);
  },
  isAvailableAsync: () => Promise.resolve(state.available),
  setItemAsync: (key: string, value: string, options: Record<string, unknown>) => {
    guard();
    state.calls.push({ key, options });
    state.items.set(scoped(key, options), value);
    return Promise.resolve();
  },
}));

const { createAppSecureStore, createSecureStore } = await import('../../../index.js');

const base = {
  accountId: 'account-1',
  appId: 'app-1',
  authentication: 'not-required',
  namespace: 'session',
} as const;

beforeEach(() => {
  state.available = true;
  state.biometrics = true;
  state.failure = undefined;
  state.items.clear();
  state.calls.length = 0;
});

test('writes, reads and removes values with normalized missing outcomes', async () => {
  const store = createSecureStore(base);

  expect(await store.read('token')).toEqual({ data: undefined, ok: true });
  expect(await store.write('token', 'secret')).toEqual({ data: undefined, ok: true });
  expect(await store.read('token')).toEqual({ data: 'secret', ok: true });
  expect(await store.remove('token')).toEqual({ data: undefined, ok: true });
  expect(await store.read('token')).toEqual({ data: undefined, ok: true });
});

test('isolates apps, accounts and namespaces', async () => {
  const store = createSecureStore(base);
  await store.write('token', 'secret');

  for (const other of [
    { ...base, appId: 'app-2' },
    { ...base, accountId: 'account-2' },
    { ...base, namespace: 'unlock' },
  ]) {
    expect(await createSecureStore(other).read('token')).toEqual({ data: undefined, ok: true });
  }
});

test('isolates app metadata from every account namespace and other apps', async () => {
  const appStore = createAppSecureStore({ appId: 'app-1', namespace: 'account-selector' });
  const accountStore = createSecureStore({
    ...base,
    accountId: 'app',
    namespace: 'account-selector',
  });

  expect(appStore.protection).toEqual({
    atRest: 'platform-protected',
    authentication: 'not-required',
  });
  await appStore.write('selected', 'account-1');
  await accountStore.write('selected', 'credential');

  expect(
    await createAppSecureStore({ appId: 'app-2', namespace: 'account-selector' }).read('selected'),
  ).toEqual({
    data: undefined,
    ok: true,
  });
  expect(await appStore.read('selected')).toEqual({ data: 'account-1', ok: true });
  expect(await accountStore.read('selected')).toEqual({ data: 'credential', ok: true });
  expect(state.calls[0]?.options).toMatchObject({
    keychainService: 'ankhorage.v1.app.app-1.account-selector',
    requireAuthentication: false,
  });
  expect(state.calls[1]?.options).toMatchObject({
    keychainService: 'ankhorage.v1.open.app-1.app.account-selector',
    requireAuthentication: false,
  });
});

test('encodes components injectively into SecureStore-valid keys', async () => {
  await createSecureStore({ ...base, appId: 'a.b', accountId: 'c' }).write('k.1', 'x');
  await createSecureStore({ ...base, appId: 'a', accountId: 'b.c' }).write('k.1', 'y');

  const [first, second] = state.calls;
  expect(first.key).toMatch(/^[A-Za-z0-9._-]+$/u);
  expect(first.options.keychainService).not.toBe(second.options.keychainService);
  expect(state.items.size).toBe(2);
});

test('declares protection and requests explicit device authentication', async () => {
  const store = createSecureStore({
    ...base,
    authentication: 'required',
    authenticationPrompt: 'Unlock',
  });

  expect(store.protection).toEqual({ atRest: 'platform-protected', authentication: 'required' });
  await store.write('token', 'secret');
  expect(state.calls[0]?.options).toMatchObject({
    authenticationPrompt: 'Unlock',
    keychainAccessible: 6,
    requireAuthentication: true,
  });
  expect(createSecureStore(base).protection.authentication).toBe('not-required');
});

test('refuses authenticated storage without device support instead of downgrading', async () => {
  state.biometrics = false;
  const store = createSecureStore({ ...base, authentication: 'required' });

  expect(store.protection.authentication).toBe('unsupported');
  const result = await store.write('token', 'secret');
  expect(result).toMatchObject({ error: { code: 'unavailable' }, ok: false });
  expect(state.calls).toHaveLength(0);
});

test('removes from the identical protected service when authentication became unsupported', async () => {
  const options = { ...base, authentication: 'required' } as const;
  await createSecureStore(options).write('token', 'secret');
  state.calls.length = 0;
  state.biometrics = false;
  const store = createSecureStore(options);

  expect(store.protection.authentication).toBe('unsupported');
  expect(await store.read('token')).toMatchObject({ error: { code: 'unavailable' }, ok: false });
  expect(await store.remove('token')).toEqual({ data: undefined, ok: true });
  expect(state.items.size).toBe(0);
  expect(state.calls).toHaveLength(1);
  expect(state.calls[0]?.options).toMatchObject({
    keychainAccessible: 6,
    keychainService: 'ankhorage.v1.auth.app-1.account-1.session',
    requireAuthentication: true,
  });
});

test('normalizes native removal failures when authentication is unsupported', async () => {
  state.biometrics = false;
  state.failure = new Error('native secret detail');
  const result = await createSecureStore({ ...base, authentication: 'required' }).remove('token');

  expect(result).toMatchObject({ error: { code: 'remove_failed' }, ok: false });
  expect(JSON.stringify(result)).not.toContain('native secret detail');
});

test('keeps removal unavailable on platforms without SecureStore', async () => {
  state.available = false;
  state.biometrics = false;

  expect(
    await createSecureStore({ ...base, authentication: 'required' }).remove('token'),
  ).toMatchObject({ error: { code: 'unavailable' }, ok: false });
  expect(state.calls).toHaveLength(0);
});

test('reports unavailable platforms without touching the native store', async () => {
  state.available = false;

  expect(await createSecureStore(base).read('token')).toMatchObject({
    error: { code: 'unavailable' },
    ok: false,
  });
  expect(state.calls).toHaveLength(0);
});

test('normalizes native failures and cancellation without leaking details', async () => {
  const store = createSecureStore(base);
  state.failure = new Error('native secret detail');

  const failed = await store.write('token', 'secret');
  expect(failed).toMatchObject({ error: { code: 'write_failed' }, ok: false });
  expect(JSON.stringify(failed)).not.toContain('native secret detail');

  state.failure = new Error('User canceled the authentication');
  const cancelled = await store.read('token');
  expect(cancelled).toMatchObject({ error: { code: 'read_failed' }, ok: false });
  expect(JSON.stringify(cancelled)).toContain('cancelled');
  expect(await store.remove('token')).toMatchObject({ error: { code: 'remove_failed' } });
});

test('rejects empty scope components and empty keys', async () => {
  expect(() => createSecureStore({ ...base, appId: '' })).toThrow(TypeError);
  expect(() => createAppSecureStore({ appId: '', namespace: 'account-selector' })).toThrow(
    TypeError,
  );
  expect(await createSecureStore(base).read('')).toMatchObject({ ok: false });
});
