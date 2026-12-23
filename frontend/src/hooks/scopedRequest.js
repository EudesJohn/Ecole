/** Abort is checked after resolution too: a transport may ignore cancellation. */
export async function runScopedRequest(load, signal, publish) {
  try {
    const data = await load(signal);
    if (!signal.aborted) publish({ status: 'ready', data, error: null });
  } catch (error) {
    if (!signal.aborted) publish({ status: 'error', data: undefined, error });
  }
}
