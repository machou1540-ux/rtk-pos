export type RouteHandler = (params: Record<string, string>) => HTMLElement | Promise<HTMLElement>;

interface RouteEntry {
  pattern: RegExp;
  keys: string[];
  handler: RouteHandler;
}

function pathToRegex(path: string): { regex: RegExp; keys: string[] } {
  const keys: string[] = [];
  const source = path
    .replace(/:/g, ':')
    .replace(/:(\w+)/g, (_, key) => {
      keys.push(key);
      return '([^/]+)';
    });
  return { regex: new RegExp(`^${source}(?=/|$)`, 'i'), keys };
}

export function createRouter() {
  const routes: RouteEntry[] = [];

  return {
    register(path: string, handler: RouteHandler) {
      const { regex, keys } = pathToRegex(path);
      routes.push({ pattern: regex, keys, handler });
    },

    match(pathname: string): { handler: RouteHandler; params: Record<string, string> } | null {
      for (const route of routes) {
        const m = pathname.match(route.pattern);
        if (m) {
          const params: Record<string, string> = {};
          route.keys.forEach((key, i) => {
            params[key] = m[i + 1] ?? '';
          });
          return { handler: route.handler, params };
        }
      }
      return null;
    },
  };
}
