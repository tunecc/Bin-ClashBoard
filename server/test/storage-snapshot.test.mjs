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
