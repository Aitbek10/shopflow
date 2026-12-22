import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { COMPARE_MAX, compareStore, toggleCompareId } from '../compare/compareStore';
import { createIdListStore, useIdList } from './idListStore';
import {
  RECENTLY_VIEWED_MAX,
  clearRecentlyViewed,
  recentlyViewedStore,
  recordRecentlyViewed,
  useRecentlyViewed,
} from './recentlyViewed';
import { STORAGE_KEYS, parseIdList, pushRecentId, readIdList, sanitizeIdList, writeIdList } from './storage';

describe('id list storage helpers', () => {
  it('sanitizes: positive integers only, de-duplicated, order kept, trimmed to max', () => {
    expect(sanitizeIdList([3, 1, 3, 7, 0, -2, 1.5, '4', null, 9], 10)).toEqual([3, 1, 7, 9]);
    expect(sanitizeIdList([5, 4, 3, 2, 1], 3)).toEqual([5, 4, 3]);
    // Not a PostgreSQL integer: the API would refuse the whole request.
    expect(sanitizeIdList([2_147_483_647, 2_147_483_648, 1], 3)).toEqual([2_147_483_647, 1]);
    expect(sanitizeIdList({ ids: [1] }, 3)).toEqual([]);
    expect(sanitizeIdList('1,2', 3)).toEqual([]);
  });

  it('parses raw storage values and tolerates corruption', () => {
    expect(parseIdList(null, 5)).toEqual([]);
    expect(parseIdList('[2,1]', 5)).toEqual([2, 1]);
    expect(parseIdList('{not json', 5)).toEqual([]);
    expect(parseIdList('"text"', 5)).toEqual([]);
    expect(parseIdList('[1,"x",{"a":1},1,4]', 5)).toEqual([1, 4]);
  });

  it('pushes the newest id first, moving duplicates up and trimming the tail', () => {
    expect(pushRecentId([], 4, 3)).toEqual([4]);
    expect(pushRecentId([1, 2, 3], 2, 3)).toEqual([2, 1, 3]);
    expect(pushRecentId([1, 2, 3], 9, 3)).toEqual([9, 1, 2]);
    expect(pushRecentId([1, 2], -1, 3)).toEqual([1, 2]);
  });

  it('reads and writes lists; an empty list removes the key', () => {
    writeIdList('test.ids', [5, 6]);
    expect(window.localStorage.getItem('test.ids')).toBe('[5,6]');
    expect(readIdList('test.ids', 10)).toEqual([5, 6]);
    writeIdList('test.ids', []);
    expect(window.localStorage.getItem('test.ids')).toBeNull();
    window.localStorage.setItem('test.ids', 'garbage');
    expect(readIdList('test.ids', 10)).toEqual([]);
  });
});

describe('createIdListStore', () => {
  it('keeps a stable snapshot and notifies subscribers on change', () => {
    const store = createIdListStore('test.store', 3);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    expect(store.get()).toEqual([]);
    expect(store.get()).toBe(store.get());

    store.set([1, 2, 3, 4]);
    expect(store.get()).toEqual([1, 2, 3]);
    expect(store.get()).toBe(store.get());
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.update((ids) => ids.filter((id) => id !== 2))).toEqual([1, 3]);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    store.set([]);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('reacts to changes made in another tab (storage event)', () => {
    const store = createIdListStore('test.tabs', 5);
    const { result } = renderHook(() => useIdList(store));
    expect(result.current).toEqual([]);

    act(() => {
      window.localStorage.setItem('test.tabs', '[8,9]');
      window.dispatchEvent(new StorageEvent('storage', { key: 'test.tabs' }));
    });
    expect(result.current).toEqual([8, 9]);

    act(() => {
      window.localStorage.setItem('test.tabs', '{broken');
      window.dispatchEvent(new StorageEvent('storage', { key: 'other.key' }));
    });
    expect(result.current).toEqual([8, 9]); // other keys are ignored

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });
    expect(result.current).toEqual([]); // corrupted value reads as empty
  });
});

describe('createIdListStore without a working localStorage', () => {
  it('keeps the list in memory when nothing can be stored', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    const store = createIdListStore('test.full', 3);
    const { result } = renderHook(() => useIdList(store));
    act(() => store.set([1, 2, 3, 4]));
    expect(result.current).toEqual([1, 2, 3]);
    expect(store.get()).toBe(store.get());
    act(() => {
      store.update((ids) => ids.filter((id) => id !== 2));
    });
    expect(result.current).toEqual([1, 3]);
    act(() => store.set([]));
    expect(result.current).toEqual([]);
  });

  it('prefers a newer list stored by another tab', () => {
    window.localStorage.setItem('test.other', '[7]');
    const store = createIdListStore('test.other', 3);
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    store.set([7, 8]);
    expect(store.get()).toEqual([7, 8]);
    setItem.mockRestore();
    window.localStorage.setItem('test.other', '[9]');
    expect(store.get()).toEqual([9]);
  });
});

describe('recently viewed', () => {
  it(`stores at most ${RECENTLY_VIEWED_MAX} ids, newest first, without duplicates`, () => {
    for (let id = 1; id <= 14; id += 1) recordRecentlyViewed(id);
    recordRecentlyViewed(10);
    const ids = recentlyViewedStore.get();
    expect(ids).toHaveLength(RECENTLY_VIEWED_MAX);
    expect(ids.slice(0, 3)).toEqual([10, 14, 13]);
    expect(ids).not.toContain(1);
    expect(ids).not.toContain(2);
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEYS.recentlyViewed) ?? '[]')).toEqual(ids);

    clearRecentlyViewed();
    expect(recentlyViewedStore.get()).toEqual([]);
    expect(window.localStorage.getItem(STORAGE_KEYS.recentlyViewed)).toBeNull();
  });

  it('uses the versioned key and survives corrupted storage', () => {
    expect(STORAGE_KEYS.recentlyViewed).toBe('shopflow.recentlyViewed.v1');
    window.localStorage.setItem(STORAGE_KEYS.recentlyViewed, '[[1],"2",{}]');
    const { result } = renderHook(() => useRecentlyViewed());
    expect(result.current.ids).toEqual([]);
    act(() => result.current.record(5));
    expect(result.current.ids).toEqual([5]);
    act(() => result.current.clear());
    expect(result.current.ids).toEqual([]);
  });
});

describe('compare list', () => {
  it(`toggles ids and refuses more than ${COMPARE_MAX}`, () => {
    expect(toggleCompareId([], 1)).toEqual({ ids: [1], result: 'added' });
    expect(toggleCompareId([1, 2], 1)).toEqual({ ids: [2], result: 'removed' });
    const full = [1, 2, 3, 4];
    expect(toggleCompareId(full, 5)).toEqual({ ids: full, result: 'full' });
    expect(toggleCompareId(full, 3).result).toBe('removed');
  });

  it('is stored under its own key and trimmed to the limit', () => {
    compareStore.set([1, 2, 3, 4, 5]);
    expect(compareStore.get()).toEqual([1, 2, 3, 4]);
    expect(window.localStorage.getItem(STORAGE_KEYS.compare)).toBe('[1,2,3,4]');
  });
});
