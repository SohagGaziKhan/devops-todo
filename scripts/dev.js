import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = resolve(fileURLToPath(new URL("..", import.meta.url)));
const node = process.execPath;
const vitePath = resolve(rootDir, "node_modules/vite/bin/vite.js");
const children = [
  spawn(node, [resolve(rootDir, "server/index.js")], { cwd: rootDir, stdio: "inherit" }),
  spawn(node, [vitePath], { cwd: rootDir, stdio: "inherit" }),
];
let stopping = false;

function stopChildren(signal = "SIGTERM") {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill(signal);
  }
}

for (const child of children) {
  child.on("error", (error) => {
    console.error("Could not start a development service:", error);
    stopChildren();
    process.exitCode = 1;
  });
  child.on("exit", (code) => {
    if (!stopping) {
      process.exitCode = code ?? 1;
      stopChildren();
    }
  });
}

process.on("SIGINT", () => stopChildren("SIGINT"));
process.on("SIGTERM", () => stopChildren("SIGTERM"));
