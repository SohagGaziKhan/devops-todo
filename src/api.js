async function request(path, options) {
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new Error("Could not reach the server. Check that the backend is running and try again.");
  }

  if (!response.ok) {
    let message = `Request failed (${response.status}). Please try again.`;
    try {
      const body = await response.json();
      if (typeof body.error === "string") message = body.error;
    } catch {
      // Keep the useful HTTP status message when the server does not return JSON.
    }
    throw new Error(message);
  }

  if (response.status === 204) return null;
  return response.json();
}

const jsonOptions = (method, body) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export async function getTasks() {
  const result = await request("/api/tasks");
  return result.tasks;
}

export async function createTask(task) {
  const result = await request("/api/tasks", jsonOptions("POST", task));
  return result.task;
}

export async function updateTask(id, changes) {
  const result = await request(
    `/api/tasks/${encodeURIComponent(id)}`,
    jsonOptions("PATCH", changes),
  );
  return result.task;
}

export function deleteTask(id) {
  return request(`/api/tasks/${encodeURIComponent(id)}`, { method: "DELETE" });
}
