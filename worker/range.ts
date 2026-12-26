// Static assets are always sent whole, but Safari only plays and seeks audio from servers that honour byte ranges.
export async function ranged(request: Request, whole: Response): Promise<Response> {
  const headers = new Headers(whole.headers);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length');
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  const asked = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') ?? '');
  if (!whole.ok || !asked || (!asked[1] && !asked[2])) return new Response(whole.body, { status: whole.status, headers });

  const data = await whole.arrayBuffer(), size = data.byteLength;
  const from = asked[1] ? Number(asked[1]) : Math.max(0, size - Number(asked[2]));
  const to = asked[1] && asked[2] ? Math.min(size - 1, Number(asked[2])) : size - 1;
  if (from > to) {
    headers.set('Content-Range', `bytes */${size}`);
    headers.set('Content-Length', '0');
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', `bytes ${from}-${to}/${size}`);
  headers.set('Content-Length', String(to - from + 1));
  return new Response(data.slice(from, to + 1), { status: 206, headers });
}
