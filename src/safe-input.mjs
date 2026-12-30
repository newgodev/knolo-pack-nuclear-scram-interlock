// Defensive fail-closed input inspection helpers (Node 20+ & frozen Object.prototype safe).
// Guards all untrusted object/array/prototype operations inside try/catch,
// rejects -0, NaN, Infinity, revoked Proxies, throwing getters, throwing .length
// Proxies, sparse arrays, exotic built-ins (incl. WeakRef, FinalizationRegistry,
// URL, URLSearchParams, Real-Node-20 DOMException, Symbol.toStringTag spoofing),
// and prototype-pollution keys with zero Object.prototype mutation.
// Apache-2.0.
import { types as nodeTypes } from 'node:util';

export const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
export const MAX_SAFE_ARRAY_ITEMS = 10_000;

const HAS_OWN = Object.prototype.hasOwnProperty;
const REFLECT_APPLY = Reflect.apply;
const OBJ_TO_STRING = Object.prototype.toString;
const WEAK_PROBE = Object.create(null);

const WEAK_REF_DEREF =
  typeof WeakRef === 'function' ? WeakRef.prototype.deref : undefined;
const FINALIZATION_UNREGISTER =
  typeof FinalizationRegistry === 'function'
    ? FinalizationRegistry.prototype.unregister
    : undefined;
const URL_HREF_GET =
  typeof URL === 'function'
    ? Object.getOwnPropertyDescriptor(URL.prototype, 'href')?.get
    : undefined;
const URL_SEARCH_PARAMS_HAS =
  typeof URLSearchParams === 'function'
    ? URLSearchParams.prototype.has
    : undefined;

const WELL_KNOWN_SYMBOLS = new Set(
  Object.getOwnPropertyNames(Symbol)
    .map((key) => Symbol[key])
    .filter((value) => typeof value === 'symbol')
);

const DOM_EXCEPTION_GETTER = (() => {
  if (typeof DOMException !== 'function' || !DOMException.prototype) {
    return undefined;
  }
  for (const prop of ['name', 'message', 'code']) {
    const getter = Object.getOwnPropertyDescriptor(
      DOMException.prototype,
      prop
    )?.get;
    if (typeof getter !== 'function') continue;
    try {
      let threwPlain = false;
      try {
        REFLECT_APPLY(getter, {}, []);
      } catch {
        threwPlain = true;
      }
      if (!threwPlain) continue;

      let threwFake = false;
      try {
        REFLECT_APPLY(getter, { name: 'x', message: 'y', code: 1 }, []);
      } catch {
        threwFake = true;
      }
      if (!threwFake) continue;

      REFLECT_APPLY(
        getter,
        Object.setPrototypeOf(new DOMException(''), null),
        []
      );
      REFLECT_APPLY(
        getter,
        Object.setPrototypeOf(new DOMException(''), Object.prototype),
        []
      );
      return getter;
    } catch {
      // Try next getter.
    }
  }
  return undefined;
})();

const DOM_EXCEPTION_BRAND_SYMBOLS = (() => {
  if (typeof DOMException !== 'function') return [];
  try {
    return Object.getOwnPropertySymbols(new DOMException('')).filter(
      (sym) => !WELL_KNOWN_SYMBOLS.has(sym)
    );
  } catch {
    return [];
  }
})();

export function safeIsArray(value) {
  try {
    return Array.isArray(value);
  } catch {
    return false;
  }
}

export function safeGetProto(value) {
  try {
    return { ok: true, proto: Object.getPrototypeOf(value) };
  } catch {
    return { ok: false, proto: null };
  }
}

export function safeOwnKeys(value) {
  try {
    return { ok: true, keys: Reflect.ownKeys(value) };
  } catch {
    return { ok: false, keys: [] };
  }
}

export function safeGet(obj, key) {
  try {
    if (!REFLECT_APPLY(HAS_OWN, obj, [key])) {
      return { ok: false, missing: true, value: undefined };
    }
    return { ok: true, missing: false, value: obj[key] };
  } catch {
    return { ok: false, missing: false, value: undefined };
  }
}

export function safeArrayLength(arr, maxLen = MAX_SAFE_ARRAY_ITEMS) {
  if (!safeIsArray(arr)) return { ok: false, length: 0, reason: 'not-an-array' };
  let len;
  try {
    len = arr.length;
  } catch {
    return { ok: false, length: 0, reason: 'array-length-threw' };
  }
  const num = safeFiniteNumber(len);
  if (!num.ok || !Number.isInteger(num.value) || num.value < 0 || num.value > maxLen) {
    return { ok: false, length: 0, reason: 'invalid-or-unbounded-array-length' };
  }
  return { ok: true, length: num.value };
}

export function safeArrayItem(arr, index) {
  try {
    if (!REFLECT_APPLY(HAS_OWN, arr, [index])) return { ok: false, value: undefined };
    return { ok: true, value: arr[index] };
  } catch {
    return { ok: false, value: undefined };
  }
}

function isExoticBuiltinSafe(value) {
  try {
    if (
      nodeTypes.isNativeError(value) ||
      nodeTypes.isDate(value) ||
      nodeTypes.isRegExp(value) ||
      nodeTypes.isMap(value) ||
      nodeTypes.isSet(value) ||
      nodeTypes.isPromise(value) ||
      nodeTypes.isArrayBufferView(value) ||
      nodeTypes.isAnyArrayBuffer(value) ||
      nodeTypes.isBoxedPrimitive(value) ||
      nodeTypes.isWeakMap(value) ||
      nodeTypes.isWeakSet(value) ||
      nodeTypes.isArgumentsObject(value) ||
      nodeTypes.isGeneratorObject(value) ||
      nodeTypes.isMapIterator(value) ||
      nodeTypes.isSetIterator(value) ||
      nodeTypes.isModuleNamespaceObject(value) ||
      nodeTypes.isExternal(value)
    ) {
      return true;
    }
    if (value instanceof Error) return true;
    if (REFLECT_APPLY(HAS_OWN, value, [Symbol.toStringTag])) return true;
    if (REFLECT_APPLY(OBJ_TO_STRING, value, []) !== '[object Object]') return true;
  } catch {
    return true;
  }
  if (WEAK_REF_DEREF) {
    try {
      REFLECT_APPLY(WEAK_REF_DEREF, value, []);
      return true;
    } catch {
      // not WeakRef
    }
  }
  if (FINALIZATION_UNREGISTER) {
    try {
      REFLECT_APPLY(FINALIZATION_UNREGISTER, value, [WEAK_PROBE]);
      return true;
    } catch {
      // not FinalizationRegistry
    }
  }
  if (URL_HREF_GET) {
    try {
      REFLECT_APPLY(URL_HREF_GET, value, []);
      return true;
    } catch {
      // not URL
    }
  }
  if (URL_SEARCH_PARAMS_HAS) {
    try {
      REFLECT_APPLY(URL_SEARCH_PARAMS_HAS, value, ['']);
      return true;
    } catch {
      // not URLSearchParams
    }
  }
  if (DOM_EXCEPTION_GETTER) {
    try {
      REFLECT_APPLY(DOM_EXCEPTION_GETTER, value, []);
      return true;
    } catch {
      // not DOMException
    }
  }
  if (DOM_EXCEPTION_BRAND_SYMBOLS.length > 0) {
    try {
      for (const sym of DOM_EXCEPTION_BRAND_SYMBOLS) {
        if (REFLECT_APPLY(HAS_OWN, value, [sym])) return true;
      }
    } catch {
      return true;
    }
  }
  return false;
}

export function isPlainObjectSafe(value) {
  if (value === null || typeof value !== 'object') return false;
  if (safeIsArray(value)) return false;
  if (isExoticBuiltinSafe(value)) return false;
  const protoRes = safeGetProto(value);
  if (!protoRes.ok) return false;
  if (protoRes.proto !== Object.prototype && protoRes.proto !== null) return false;
  const own = safeOwnKeys(value);
  if (!own.ok) return false;
  for (const k of own.keys) {
    if (typeof k === 'string' && FORBIDDEN_KEYS.has(k)) return false;
  }
  return true;
}

export function safeFiniteNumber(value) {
  try {
    if (typeof value !== 'number') return { ok: false, reason: 'not-a-number' };
    if (Object.is(value, -0)) return { ok: false, reason: 'negative-zero-rejected' };
    if (!Number.isFinite(value)) return { ok: false, reason: 'non-finite-number' };
    return { ok: true, value };
  } catch {
    return { ok: false, reason: 'number-read-error' };
  }
}

export function safeNonNegInt(value) {
  const num = safeFiniteNumber(value);
  if (!num.ok) return num;
  if (!Number.isInteger(num.value) || num.value < 0) {
    return { ok: false, reason: 'not-non-negative-integer' };
  }
  return num;
}

export function safeNonEmptyString(value) {
  try {
    if (typeof value !== 'string') return { ok: false, reason: 'not-a-string' };
    const trimmed = value.trim();
    if (trimmed.length === 0) return { ok: false, reason: 'empty-string' };
    return { ok: true, value: trimmed };
  } catch {
    return { ok: false, reason: 'string-read-error' };
  }
}

export function safeBoolean(value) {
  try {
    if (typeof value !== 'boolean') return { ok: false, reason: 'not-a-boolean' };
    return { ok: true, value };
  } catch {
    return { ok: false, reason: 'boolean-read-error' };
  }
}
