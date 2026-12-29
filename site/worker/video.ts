// The one piece of server code. Messages plays the link preview only if it can ask for the video in pieces, which plain file hosting can't do.
interface Env { ASSETS: { fetch(url: string): Promise<Response> } }
export default {
  async fetch(request: Request, env: Env) {
    const file = await env.ASSETS.fetch(request.url), headers = new Headers(file.headers), all = new Uint8Array(await file.arrayBuffer()), size = all.length;
    if (!file.ok) return new Response(null, { status: file.status });
    headers.set("accept-ranges", "bytes");
    const body = (part: Uint8Array, status: number) => { headers.set("content-length", String(part.length)); return new Response(request.method === "HEAD" ? null : part as BodyInit, { status, headers }); };
    const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
    if (!m || (!m[1] && !m[2])) return body(all, 200);
    const from = m[1] ? +m[1] : Math.max(0, size - +m[2]), to = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    if (from > to) { headers.set("content-range", `bytes */${size}`); return body(new Uint8Array(), 416); }
    headers.set("content-range", `bytes ${from}-${to}/${size}`);
    return body(all.subarray(from, to + 1), 206);
  },
};
