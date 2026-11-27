// Spaces are written as "+", the way URLSearchParams writes them.
const encode = (text: string) => encodeURIComponent(text).replace(/%20/g, "+");

/** Builds "a=1&b=2" for a URL, leaving out values that are missing or empty. */
export const queryString = (params: Record<string, string | number | undefined>) =>
  // Written out by hand rather than with URLSearchParams, whose phone version has been patchy.
  Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== "")
    .map(([key, value]) => `${encode(key)}=${encode(String(value))}`)
    .join("&");
