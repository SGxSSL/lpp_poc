const API_BASE_URL = "http://localhost:8000";

// `action` completes the sentence "We couldn't ...", for example "load your leads".
export async function request(path, action, options) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      signal: AbortSignal.timeout(30000),
      ...options,
    });
  } catch {
    throw new Error(
      `We couldn't ${action}. The server isn't responding. Check your connection, then try again.`
    );
  }
  if (!response.ok) {
    const error = new Error(
      `We couldn't ${action}. Something went wrong on the server.`
    );
    error.status = response.status;
    throw error;
  }
  return response.json();
}
