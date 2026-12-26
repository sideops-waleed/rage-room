import { type Db, scoreboard } from './board.ts';
import { ranged } from './range.ts';

interface Env { ASSETS: { fetch(request: Request | URL): Promise<Response> }; DB: Db }

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return scoreboard(request, env.DB);
    if (url.pathname.startsWith('/audio/')) return ranged(request, await env.ASSETS.fetch(url));
    return env.ASSETS.fetch(request);
  },
};
