/**
 * Shared request cancellation, argument normalization, and ref-counted AbortController helpers.
 * Accounts for `axios.js` `normalizeError`, which strips `CanceledError` / `ERR_CANCELED`
 * down to `Error("canceled")`.
 */
export const createAbortError = () =>
  Object.assign(new Error("canceled"), {
    name: "AbortError",
    code: "ERR_CANCELED",
  });

export const isAbortError = (err, signal) =>
  Boolean(
    signal?.aborted ||
      err?.name === "CanceledError" ||
      err?.name === "AbortError" ||
      err?.code === "ERR_CANCELED" ||
      err?.message === "canceled"
  );

export const normalizeFetchArgs = (forceOrOptions = false, maybeOptions = {}) => {
  if (typeof forceOrOptions === "object" && forceOrOptions !== null) {
    return {
      force: Boolean(forceOrOptions.force),
      signal: forceOrOptions.signal,
    };
  }
  return {
    force: Boolean(forceOrOptions),
    signal: maybeOptions?.signal,
  };
};

/**
 * Wraps a shared in-flight singleton promise with per-caller AbortSignal handling
 * and ref-counted AbortController cancellation. The underlying controller is only
 * aborted when ALL active callers abort (`activeCallers.size === 0`).
 */
export function awaitWithAbortSignal(promise, controller, activeCallers, signal) {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  const callerToken = Symbol("caller");
  activeCallers.add(callerToken);

  return new Promise((resolve, reject) => {
    let settled = false;

    const onAbort = () => {
      if (settled) return;
      settled = true;
      activeCallers.delete(callerToken);
      if (signal) {
        signal.removeEventListener("abort", onAbort);
      }
      if (activeCallers.size === 0) {
        controller?.abort();
      }
      reject(createAbortError());
    };

    const cleanup = () => {
      activeCallers.delete(callerToken);
      if (signal) {
        signal.removeEventListener("abort", onAbort);
      }
    };

    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }

    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(value);
      },
      (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      }
    );
  });
}
