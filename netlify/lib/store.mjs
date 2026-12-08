// Key-value storage for the functions: Netlify Blobs in production, a plain
// in-memory map for local development and tests (SCAN_STORE=memory).

import { env } from './http.mjs';

const memory = new Map(); // store name -> Map of key -> JSON string

function memoryStore(name) {
  if (!memory.has(name)) memory.set(name, new Map());
  const map = memory.get(name);
  return {
    async get(key) { return map.has(key) ? JSON.parse(map.get(key)) : null; },
    async setJSON(key, value) { map.set(key, JSON.stringify(value)); },
  };
}

const blobStores = new Map();

/** Throws if Netlify Blobs can't be loaded; callers decide whether to fail open or closed. */
export async function namedStore(name) {
  if (env('SCAN_STORE') === 'memory') return memoryStore(name);
  if (!blobStores.has(name)) {
    const { getStore } = await import('@netlify/blobs');
    blobStores.set(name, getStore({ name, consistency: 'strong' }));
  }
  return blobStores.get(name);
}

/** Tests only: forget everything held in memory. */
export function resetMemoryStores() { memory.clear(); }
