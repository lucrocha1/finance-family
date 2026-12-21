export function idDoYoutube(url: string): string | null {
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com") {
    const [, tipo, resto] = u.pathname.split("/");
    if (tipo === "watch") id = u.searchParams.get("v");
    else if (tipo === "shorts" || tipo === "embed") id = resto ?? null;
  }
  return id && /^[\w-]+$/.test(id) ? id : null;
}

export function capaDoYoutube(url: string): string | null {
  const id = idDoYoutube(url);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}
