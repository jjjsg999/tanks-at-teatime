/* A stand-in for J Games Library, which asks the game who is in a room. /?room=... passes on the answer. /?call=... tries another method. */
export default {
  async fetch(request: Request, env: { TANKS: Record<string, (room: unknown) => Promise<unknown>> }): Promise<Response> {
    const q = new URL(request.url).searchParams, call = q.get("call") ?? "table";
    try { return Response.json({ ok: await env.TANKS[call](q.get("room")) }); } catch (e) { return Response.json({ error: String(e) }); }
  },
};
