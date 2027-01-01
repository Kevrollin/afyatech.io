import { AppError } from './errors'

/**
 * Downloads a part of the dashboard and bridges short interruptions of the connection. If it still fails,
 * the connection is gone, or a new version was published and the old files no longer exist. Safari also
 * remembers a failure of files that several pages share. In all these cases, reloading the page helps.
 */
export async function loadPage<T>(load: () => Promise<T>, waits = [500, 1500]): Promise<T> {
  try {
    return await load()
  } catch (cause) {
    const [wait, ...others] = waits
    if (wait === undefined) {
      throw Object.assign(new AppError('Check your internet connection, then reload the page. Your saved records are safe.', 'PAGE_NOT_LOADED'), { cause })
    }
    await new Promise((resolve) => setTimeout(resolve, wait))
    return loadPage(load, others)
  }
}
