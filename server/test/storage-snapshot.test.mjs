import assert from 'node:assert/strict'
import test from 'node:test'

import {
  ACTIVE_UUID_KEY,
  BACKEND_LIST_KEY,
  LEGACY_ACCESS_AUTH_KEY,
  STORAGE_KEEPALIVE_BODY_LIMIT_BYTES,
  shouldUseStorageKeepalive,
  stabilizeManagedStorageSnapshot,
} from '../../src/helper/storageSnapshot.ts'

const backendList = JSON.stringify([
  { uuid: 'b1', label: 'first' },
  { uuid: 'b2', label: 'second' },
])

test('keeps a valid local active backend over a stale remote selection', () => {
  const result = stabilizeManagedStorageSnapshot(
    {
      [BACKEND_LIST_KEY]: backendList,
      [ACTIVE_UUID_KEY]: 'b1',
      'config/theme': 'dark',
    },
    {
      [BACKEND_LIST_KEY]: backendList,
      [ACTIVE_UUID_KEY]: 'b2',
    },
  )

  assert.equal(result[ACTIVE_UUID_KEY], 'b2')
  assert.equal(result[BACKEND_LIST_KEY], backendList)
  assert.equal(result['config/theme'], 'dark')
})

test('uses a valid remote active backend when local selection is missing', () => {
  const result = stabilizeManagedStorageSnapshot(
    {
      [BACKEND_LIST_KEY]: backendList,
      [ACTIVE_UUID_KEY]: 'b2',
    },
    {},
  )

  assert.equal(result[ACTIVE_UUID_KEY], 'b2')
})

test('falls back to the first backend when neither side has a valid selection', () => {
  const result = stabilizeManagedStorageSnapshot(
    {
      [BACKEND_LIST_KEY]: backendList,
      [ACTIVE_UUID_KEY]: 'missing',
    },
    {
      [BACKEND_LIST_KEY]: backendList,
      [ACTIVE_UUID_KEY]: 'also-missing',
    },
  )

  assert.equal(result[ACTIVE_UUID_KEY], 'b1')
})

test('keeps local backend list and selection when remote list is empty', () => {
  const result = stabilizeManagedStorageSnapshot(
    {
      'config/theme': 'dark',
    },
    {
      [BACKEND_LIST_KEY]: backendList,
      [ACTIVE_UUID_KEY]: 'b2',
    },
  )

  assert.equal(result[BACKEND_LIST_KEY], backendList)
  assert.equal(result[ACTIVE_UUID_KEY], 'b2')
  assert.equal(result['config/theme'], 'dark')
})

test('removes active backend when no backend list exists anywhere', () => {
  const result = stabilizeManagedStorageSnapshot(
    {
      [ACTIVE_UUID_KEY]: 'b1',
      [LEGACY_ACCESS_AUTH_KEY]: 'true',
    },
    {},
  )

  assert.equal(ACTIVE_UUID_KEY in result, false)
  assert.equal(LEGACY_ACCESS_AUTH_KEY in result, false)
})

test('uses the remote backend list over a different local list', () => {
  const localList = JSON.stringify([{ uuid: 'old' }])
  const result = stabilizeManagedStorageSnapshot(
    {
      [BACKEND_LIST_KEY]: backendList,
      [ACTIVE_UUID_KEY]: 'b2',
    },
    {
      [BACKEND_LIST_KEY]: localList,
      [ACTIVE_UUID_KEY]: 'old',
    },
  )

  assert.equal(result[BACKEND_LIST_KEY], backendList)
  assert.equal(result[ACTIVE_UUID_KEY], 'b2')
})

test('uses the remote list when local active is missing from the remote list', () => {
  const localList = JSON.stringify([
    { uuid: 'b1', label: 'first' },
    { uuid: 'b2', label: 'second' },
  ])
  const staleRemoteList = JSON.stringify([{ uuid: 'b1', label: 'first' }])

  const result = stabilizeManagedStorageSnapshot(
    {
      [BACKEND_LIST_KEY]: staleRemoteList,
      [ACTIVE_UUID_KEY]: 'b1',
      'config/theme': 'dark',
    },
    {
      [BACKEND_LIST_KEY]: localList,
      [ACTIVE_UUID_KEY]: 'b2',
    },
  )

  assert.equal(result[BACKEND_LIST_KEY], staleRemoteList)
  assert.equal(result[ACTIVE_UUID_KEY], 'b1')
  assert.equal(result['config/theme'], 'dark')
})

test('keeps a local active backend that exists in the remote list even when local list differs', () => {
  const localList = JSON.stringify([{ uuid: 'old' }])

  const result = stabilizeManagedStorageSnapshot(
    {
      [BACKEND_LIST_KEY]: backendList,
      [ACTIVE_UUID_KEY]: 'b1',
    },
    {
      [BACKEND_LIST_KEY]: localList,
      [ACTIVE_UUID_KEY]: 'b2',
    },
  )

  assert.equal(result[BACKEND_LIST_KEY], backendList)
  assert.equal(result[ACTIVE_UUID_KEY], 'b2')
})

test('falls back to remote active backend when local selection is invalid', () => {
  const result = stabilizeManagedStorageSnapshot(
    {
      [BACKEND_LIST_KEY]: backendList,
      [ACTIVE_UUID_KEY]: 'b2',
    },
    {
      [BACKEND_LIST_KEY]: backendList,
      [ACTIVE_UUID_KEY]: 'missing',
    },
  )

  assert.equal(result[ACTIVE_UUID_KEY], 'b2')
})

test('uses keepalive for storage request bodies within the size limit', () => {
  const body = JSON.stringify({ entries: { [BACKEND_LIST_KEY]: backendList } })

  assert.equal(shouldUseStorageKeepalive(body), true)
})

test('disables keepalive for storage request bodies over the size limit', () => {
  const withinLimit = 'a'.repeat(STORAGE_KEEPALIVE_BODY_LIMIT_BYTES)
  const overLimit = 'a'.repeat(STORAGE_KEEPALIVE_BODY_LIMIT_BYTES + 1)

  assert.equal(shouldUseStorageKeepalive(withinLimit), true)
  assert.equal(shouldUseStorageKeepalive(overLimit), false)
})

test('measures the keepalive size limit in UTF-8 bytes', () => {
  const withinLimit = '中'.repeat(STORAGE_KEEPALIVE_BODY_LIMIT_BYTES / 3)
  const overLimit = `${withinLimit}中`

  assert.equal(shouldUseStorageKeepalive(withinLimit), true)
  assert.equal(shouldUseStorageKeepalive(overLimit), false)
})

import {
  BACKEND_LIST_KEY as MERGE_BACKEND_LIST_KEY,
  filterManagedStorageSnapshot,
  isManagedStorageKey,
  mergeManagedStorageSnapshot,
  snapshotsEqual,
} from '../../src/helper/storageSnapshot.ts'

const mergedBackendList = JSON.stringify([
  { uuid: 'b1', label: 'first' },
  { uuid: 'b2', label: 'second' },
])

test('keeps a local modified config value over a stale remote value', () => {
  const result = mergeManagedStorageSnapshot({
    local: { 'config/provider-proxy-category-feature-enabled': 'false' },
    remote: { 'config/provider-proxy-category-feature-enabled': 'true' },
    base: { 'config/provider-proxy-category-feature-enabled': 'true' },
  })

  assert.equal(result['config/provider-proxy-category-feature-enabled'], 'false')
})

test('adopts a remote update when local is unchanged relative to base', () => {
  const result = mergeManagedStorageSnapshot({
    local: { 'config/default-theme': 'light' },
    remote: { 'config/default-theme': 'dark' },
    base: { 'config/default-theme': 'light' },
  })

  assert.equal(result['config/default-theme'], 'dark')
})

test('prefers local when both sides changed the same config key', () => {
  const result = mergeManagedStorageSnapshot({
    local: { 'config/connection-sort-key': 'download' },
    remote: { 'config/connection-sort-key': 'recent' },
    base: { 'config/connection-sort-key': 'default' },
  })

  assert.equal(result['config/connection-sort-key'], 'download')
})

test('keeps single-sided config keys from either side', () => {
  const result = mergeManagedStorageSnapshot({
    local: {
      'config/connection-sort-key': 'download',
      'config/independent-latency-test': 'false',
    },
    remote: {
      'config/table-sorting': JSON.stringify([{ id: 'dlSpeed', desc: true }]),
    },
    base: {
      'config/connection-sort-key': 'default',
      'config/independent-latency-test': 'false',
    },
  })

  assert.equal(result['config/connection-sort-key'], 'download')
  assert.equal(result['config/independent-latency-test'], 'false')
  assert.equal(result['config/table-sorting'], JSON.stringify([{ id: 'dlSpeed', desc: true }]))
})

test('does not delete a local config key when the remote snapshot is missing it', () => {
  const result = mergeManagedStorageSnapshot({
    local: { 'config/connection-sort-key': 'download' },
    remote: {},
    base: { 'config/connection-sort-key': 'default' },
  })

  assert.equal(result['config/connection-sort-key'], 'download')
})

test('prioritizes existing local config values and fills missing keys on first run without base', () => {
  const result = mergeManagedStorageSnapshot({
    local: { 'config/connection-sort-key': 'download' },
    remote: {
      'config/connection-sort-key': 'default',
      'config/default-theme': 'dark',
    },
    base: null,
  })

  assert.equal(result['config/connection-sort-key'], 'download')
  assert.equal(result['config/default-theme'], 'dark')
})

test('keeps backend selection semantics in the merged snapshot', () => {
  const result = mergeManagedStorageSnapshot({
    local: {
      [MERGE_BACKEND_LIST_KEY]: JSON.stringify([{ uuid: 'old' }, { uuid: 'b2' }]),
      [ACTIVE_UUID_KEY]: 'b2',
      'config/independent-latency-test': 'false',
    },
    remote: {
      [MERGE_BACKEND_LIST_KEY]: JSON.stringify([{ uuid: 'b1' }, { uuid: 'b2' }]),
      [ACTIVE_UUID_KEY]: 'b1',
      'config/independent-latency-test': 'true',
    },
    base: {
      [MERGE_BACKEND_LIST_KEY]: JSON.stringify([{ uuid: 'old' }, { uuid: 'b2' }]),
      [ACTIVE_UUID_KEY]: 'b2',
      'config/independent-latency-test': 'true',
    },
  })

  assert.equal(result[MERGE_BACKEND_LIST_KEY], JSON.stringify([{ uuid: 'b1' }, { uuid: 'b2' }]))
  assert.equal(result[ACTIVE_UUID_KEY], 'b2')
  assert.equal(result['config/independent-latency-test'], 'false')
})

test('falls back to the local backend list through the merged snapshot when remote list is empty', () => {
  const result = mergeManagedStorageSnapshot({
    local: {
      [MERGE_BACKEND_LIST_KEY]: mergedBackendList,
      [ACTIVE_UUID_KEY]: 'b2',
    },
    remote: {},
    base: null,
  })

  assert.equal(result[MERGE_BACKEND_LIST_KEY], mergedBackendList)
  assert.equal(result[ACTIVE_UUID_KEY], 'b2')
})

test('filters out non-managed keys and legacy auth keys from snapshots', () => {
  const filtered = filterManagedStorageSnapshot({
    'config/default-theme': 'dark',
    'setup/active-uuid': 'b1',
    'rule-provider-cache/source-metadata': '{}',
    'cache/view': 'x',
    'config/access-password-authenticated': 'true',
    'config/non-string': 123,
  })

  assert.deepEqual(filtered, {
    'config/default-theme': 'dark',
    'setup/active-uuid': 'b1',
  })
  assert.equal(isManagedStorageKey('config/default-theme'), true)
  assert.equal(isManagedStorageKey('setup/active-uuid'), true)
  assert.equal(isManagedStorageKey('rule-provider-cache/source-metadata'), false)
  assert.equal(isManagedStorageKey('config/access-password-authenticated'), false)
})

test('compares snapshots independent of key order', () => {
  assert.equal(
    snapshotsEqual({ 'config/a': '1', 'config/b': '2' }, { 'config/b': '2', 'config/a': '1' }),
    true,
  )
  assert.equal(snapshotsEqual({ 'config/a': '1' }, { 'config/a': '1', 'config/b': '2' }), false)
  assert.equal(snapshotsEqual({ 'config/a': '1' }, { 'config/a': '2' }), false)
})
