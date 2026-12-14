#!/usr/bin/env node
// `pnpm run dev`: starts the Express API (port 4000) and the Vite client (port 5173) together.
// Plain Node, so it works the same on Windows, macOS and Linux without extra packages.
import { spawn } from "node:child_process";

const processes = [
  { name: "server", colour: "\x1b[36m", command: "pnpm run dev:server" },
  { name: "web", colour: "\x1b[35m", command: "pnpm run dev:web" },
];

const children = processes.map(({ name, colour, command }) => {
  const child = spawn(command, { shell: true, stdio: ["inherit", "pipe", "pipe"], env: process.env });
  const prefix = `${colour}[${name}]\x1b[0m `;
  const relay = (stream, target) => {
    let buffer = "";
    stream.on("data", (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) target.write(prefix + line + "\n");
    });
  };
  relay(child.stdout, process.stdout);
  relay(child.stderr, process.stderr);
  child.on("exit", (code) => {
    console.log(`${prefix}exited with code ${code}`);
    stopAll(code ?? 0);
  });
  return child;
});

let stopping = false;
function stopAll(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (child.exitCode === null) child.kill();
  setTimeout(() => process.exit(code), 300);
}

process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));
