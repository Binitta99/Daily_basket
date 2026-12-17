// True when an error looks like "no internet" (as opposed to a real server error)
export const isNetworkError = (e: unknown) =>
  !navigator.onLine ||
  e instanceof TypeError ||
  /failed to fetch|network|load failed/i.test((e as Error)?.message ?? '')
