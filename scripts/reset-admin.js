/**
 * Reset bootstrap admin password from env (or defaults).
 * Usage: node scripts/reset-admin.js
 */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const db = require("../server/db");

const username = process.env.ADMIN_USERNAME || "admin";
const password = process.env.ADMIN_PASSWORD || "ChangeMe123!";

const result = db.ensureAdmin(username, password);
const user = db.findUserByUsername(username);
const ok = user && db.verifyPassword(user, password);

console.log(
  JSON.stringify(
    {
      username,
      created: Boolean(result.created),
      updated: Boolean(result.updated),
      passwordMatchesEnv: Boolean(ok),
      hint: ok
        ? `Login with username "${username}" and your ADMIN_PASSWORD (default ChangeMe123! if unset).`
        : "Password verify failed — check ADMIN_PASSWORD.",
    },
    null,
    2
  )
);

if (!ok) process.exit(1);
