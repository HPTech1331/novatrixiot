/**
 * Force-reset bootstrap admin password from env (or defaults).
 * Usage: npm run reset-admin
 */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const db = require("../server/db");

const username = process.env.ADMIN_USERNAME || "admin";
const password = process.env.ADMIN_PASSWORD || "ChangeMe123!";

const result = db.forceSetAdminPassword(username, password);
const user = db.findUserByUsername(username);
const ok = user && db.verifyPassword(user, password);

console.log(
  JSON.stringify(
    {
      username,
      created: Boolean(result.created),
      updated: Boolean(result.updated),
      passwordMatches: Boolean(ok),
      dbPath: db.dbPath,
      hint: ok
        ? `Login with username "${username}" and password from ADMIN_PASSWORD (default ChangeMe123! if unset). Restart the server if it is already running.`
        : "Password verify failed after reset.",
    },
    null,
    2
  )
);

if (!ok) process.exit(1);
