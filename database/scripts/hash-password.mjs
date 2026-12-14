#!/usr/bin/env node
// Prints a password hash in the format the server expects (USER.password_hash).
// Usage: node database/scripts/hash-password.mjs "MyNewPassword1!"
import { randomBytes, scryptSync } from "node:crypto";

const password = process.argv[2];
if (!password) {
  console.error('Usage: node database/scripts/hash-password.mjs "<password>"');
  process.exit(1);
}

const N = 16384;
const r = 8;
const p = 1;
const salt = randomBytes(16);
const hash = scryptSync(password, salt, 32, { N, r, p });
console.log(`scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${hash.toString("base64")}`);
