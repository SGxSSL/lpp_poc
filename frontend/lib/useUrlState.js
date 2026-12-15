import { useSearchParams } from "next/navigation";

// Keeps view settings in the address, so Back, reload and bookmarks restore them.
// Never use it for customer details: addresses end up in browser history.
export function useUrlState(defaults) {
  const params = useSearchParams();
  const state = Object.fromEntries(
    Object.entries(defaults).map(([key, fallback]) => [key, params.get(key) ?? fallback])
  );
  const setState = (changes) => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value === defaults[key]) next.delete(key);
      else next.set(key, value);
    }
    const query = next.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query && `?${query}`}`);
  };
  return [state, setState];
}
