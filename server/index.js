import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataFile = resolve(process.env.TODO_DATA_FILE ?? resolve(rootDir, "server/data/tasks.json"));
const distDir = resolve(rootDir, "dist");
const maxBodyBytes = 16 * 1024;
const validPhases = new Set(Array.from({ length: 10 }, (_, index) => index + 1));
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

const initialTasks = [
  { id: "task-1", text: "chmod, chown, sudo — permission commands practice koro", phase: 1, done: true },
  { id: "task-2", text: "SSH diye remote server-e login koro (key-based auth)", phase: 1, done: false },
  { id: "task-3", text: "Nginx reverse proxy config likho (VPS-e)", phase: 2, done: false },
  { id: "task-4", text: "MERN app-er Dockerfile lekho (frontend + backend)", phase: 3, done: false },
];

let tasks = [];
let mutationQueue = Promise.resolve();

function isTask(value) {
  return value !== null
    && typeof value === "object"
    && typeof value.id === "string"
    && typeof value.text === "string"
    && validPhases.has(value.phase)
    && typeof value.done === "boolean";
}

async function loadTasks() {
  try {
    const storedTasks = JSON.parse(await readFile(dataFile, "utf8"));
    if (!Array.isArray(storedTasks) || !storedTasks.every(isTask)) {
      throw new Error("Task data file has an invalid format.");
    }
    return storedTasks;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    await mkdir(dirname(dataFile), { recursive: true });
    await writeFile(dataFile, `${JSON.stringify(initialTasks, null, 2)}\n`, { flag: "wx" })
      .catch(async (writeError) => {
        if (writeError.code !== "EEXIST") throw writeError;
      });
    return JSON.parse(await readFile(dataFile, "utf8"));
  }
}

function sendJson(response, status, payload) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(payload === null ? "" : JSON.stringify(payload));
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBodyBytes) {
      const error = new Error("Request body must be 16 KB or smaller.");
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Request body must contain valid JSON.");
    error.status = 400;
    throw error;
  }
}

function validateNewTask(body) {
  if (
    body === null
    || typeof body !== "object"
    || Array.isArray(body)
    || typeof body.text !== "string"
    || body.text.trim().length === 0
    || body.text.trim().length > 200
    || !Number.isInteger(body.phase)
    || !validPhases.has(body.phase)
  ) {
    const error = new Error("A task needs text (1–200 characters) and a valid phase (1–10).");
    error.status = 400;
    throw error;
  }
}

function runMutation(change) {
  const operation = mutationQueue.then(async () => {
    const result = await change(tasks);
    if (result.nextTasks) {
      const tempFile = `${dataFile}.${randomUUID()}.tmp`;
      try {
        await writeFile(tempFile, `${JSON.stringify(result.nextTasks, null, 2)}\n`, { flag: "wx" });
        await rename(tempFile, dataFile);
      } catch (error) {
        await unlink(tempFile).catch((cleanupError) => {
          if (cleanupError.code !== "ENOENT") throw cleanupError;
        });
        throw error;
      }
      tasks = result.nextTasks;
    }
    return result.response;
  });
  mutationQueue = operation.catch(() => {});
  return operation;
}

async function serveStatic(pathname, response, method) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendJson(response, 400, { error: "Invalid URL path." });
    return;
  }

  const requestedPath = decodedPath === "/" ? "/index.html" : decodedPath;
  const filePath = resolve(distDir, `.${requestedPath}`);
  if (filePath !== distDir && !filePath.startsWith(`${distDir}${sep}`)) {
    sendJson(response, 404, { error: "Not found." });
    return;
  }

  try {
    const content = await readFile(filePath);
    response.writeHead(200, {
      "Content-Type": contentTypes[extname(filePath)] ?? "application/octet-stream",
      "Content-Length": content.length,
    });
    response.end(method === "HEAD" ? undefined : content);
  } catch (error) {
    if (error.code !== "ENOENT" && error.code !== "EISDIR") throw error;
    sendJson(response, 404, { error: "Not found. Run `npm run build` to create the frontend." });
  }
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    if (url.pathname === "/api/health" && request.method === "GET") {
      sendJson(response, 200, { status: "ok" });
      return;
    }

    if (url.pathname === "/api/tasks" && request.method === "GET") {
      sendJson(response, 200, { tasks });
      return;
    }

    if (url.pathname === "/api/tasks" && request.method === "POST") {
      const body = await readJson(request);
      validateNewTask(body);
      const task = await runMutation((currentTasks) => {
        const newTask = {
          id: randomUUID(),
          text: body.text.trim(),
          phase: body.phase,
          done: false,
        };
        return {
          nextTasks: [...currentTasks, newTask],
          response: newTask,
        };
      });
      sendJson(response, 201, { task });
      return;
    }

    const taskMatch = url.pathname.match(/^\/api\/tasks\/([^/]+)$/);
    if (taskMatch && request.method === "PATCH") {
      const id = decodeURIComponent(taskMatch[1]);
      const body = await readJson(request);
      if (
        body === null
        || typeof body !== "object"
        || Array.isArray(body)
        || Object.keys(body).length !== 1
        || typeof body.done !== "boolean"
      ) {
        const error = new Error("Only the task's done status can be updated.");
        error.status = 400;
        throw error;
      }
      const task = await runMutation((currentTasks) => {
        const existingTask = currentTasks.find((item) => item.id === id);
        if (!existingTask) {
          const error = new Error("Task not found.");
          error.status = 404;
          throw error;
        }
        const updatedTask = { ...existingTask, done: body.done };
        return {
          nextTasks: currentTasks.map((item) => (item.id === id ? updatedTask : item)),
          response: updatedTask,
        };
      });
      sendJson(response, 200, { task });
      return;
    }

    if (taskMatch && request.method === "DELETE") {
      const id = decodeURIComponent(taskMatch[1]);
      const deleted = await runMutation((currentTasks) => {
        if (!currentTasks.some((item) => item.id === id)) {
          const error = new Error("Task not found.");
          error.status = 404;
          throw error;
        }
        return {
          nextTasks: currentTasks.filter((item) => item.id !== id),
          response: null,
        };
      });
      sendJson(response, 204, deleted);
      return;
    }

    if (url.pathname.startsWith("/api/")) {
      sendJson(response, 404, { error: "API endpoint not found." });
      return;
    }

    if (request.method === "GET" || request.method === "HEAD") {
      await serveStatic(url.pathname, response, request.method);
      return;
    }

    sendJson(response, 405, { error: "Method not allowed." });
  } catch (error) {
    if (!response.headersSent) {
      sendJson(response, error.status ?? 500, {
        error: error.status ? error.message : "The server could not complete this request.",
      });
    } else {
      response.destroy(error);
    }
    if (!error.status) console.error("Request failed:", error);
  }
});

try {
  tasks = await loadTasks();
} catch (error) {
  console.error("Could not load task data:", error);
  process.exitCode = 1;
} 

if (process.exitCode !== 1) {
  const port = Number(process.env.PORT ?? 3001);
  server.listen(port, "0.0.0.0", () => {
    console.log(`Todo API and web server listening on http://localhost:${port}`);
  });
  server.on("error", (error) => {
    console.error("Could not start the server:", error);
    process.exitCode = 1;
  });
}
