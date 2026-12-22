// React Native's URL implementation rejects localhost as a base for relative paths.
export function origin(value: string, dev: boolean) {
  const base = value.replace(/\/$/, "");
  if (
    /^https:\/\/[a-zA-Z0-9.-]+(:[0-9]{1,5})?$/.test(base) ||
    (dev &&
      /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:[0-9]{1,5})?$/.test(
        base,
      ))
  )
    return base;
  throw Error("Configure EXPO_PUBLIC_GLEN_URL with an HTTPS origin.");
}
export function imageURL(base: string, path: string) {
  if (!path) return "";
  const relative = path.startsWith(base + "/") ? path.slice(base.length) : path;
  if (
    !/^\/?[a-zA-Z0-9_-][a-zA-Z0-9_./-]*$/.test(relative) ||
    relative.includes("..")
  )
    return "";
  return base + "/" + relative.replace(/^\//, "");
}
export function stripeCheckout(url: string) {
  return url.startsWith("https://checkout.stripe.com/");
}
export class Expired extends Error {}
export async function request(base: string, path: string, body?: object) {
  if (!/^[a-z][a-z0-9-]*(\?.*)?$/.test(path))
    throw Error("Unknown Glen action");
  const control = new AbortController();
  const timeout = setTimeout(() => control.abort(), 20000);
  try {
    const res = await fetch(`${base}/api/${path}`, {
      method: body ? "POST" : "GET",
      credentials: "include",
      headers: { "X-Glen": "1", "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: control.signal,
    });
    if (res.status === 401 && path !== "login")
      throw new Expired("Please sign in again.");
    if (!res.ok)
      throw Error(
        res.status >= 500
          ? "Glen is unavailable. Refresh before retrying."
          : (await res.text()).trim().slice(0, 180) || "Request declined",
      );
    const result = await res.json();
    if (result?.success === false) throw Error(result.message);
    return result;
  } finally {
    clearTimeout(timeout);
  }
}
export type Thread = { property: string; to: string; name: string };
export function inbox(data: any, host: boolean) {
  const user = data.me[0].user_id;
  const homes = new Map<string, string>(
    data.properties
      .filter((p: any) => (p.host_id === user) === host)
      .map((p: any) => [p.property_id, p.name]),
  );
  const messages = data.messages.filter((m: any) => homes.has(m.property_id));
  const threads = new Map<
    string,
    Thread & { preview: string; unread: boolean }
  >();
  for (const m of messages) {
    const mine = m.sender_id === user;
    const to = mine ? m.receiver_id : m.sender_id;
    const key = m.property_id + ":" + to;
    const previous = threads.get(key);
    threads.delete(key);
    threads.set(key, {
      property: m.property_id,
      to,
      name: mine ? m.receiver : m.sender,
      preview: m.content,
      unread: !!previous?.unread || (!mine && !m.is_read),
    });
  }
  return { homes, messages, threads: Array.from(threads.values()).reverse() };
}
