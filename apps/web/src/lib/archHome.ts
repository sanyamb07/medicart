// The Emerald Arch home (owner approved 1 Jan 2027) is the home page. On the
// local dev server, ?hero=<other> still shows the older studies for
// comparison; production builds ignore the parameter.
export function isArchHome(pathname: string, search: string): boolean {
  if (pathname !== "/") return false;
  if (!import.meta.env.DEV) return true;
  const hero = new URLSearchParams(search).get("hero");
  return !hero || hero === "arch";
}
