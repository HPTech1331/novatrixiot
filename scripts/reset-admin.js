/**
 * Force-reset bootstrap admin password from env (or defaults).
 * Usage: npm run reset-admin
 */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const db = require("../server/db");

async function main() {
  const username = process.env.ADMIN_USERNAME || "admin";
  const password = process.env.ADMIN_PASSWORD || "ChangeMe123!";

  await db.init();
  const result = await db.forceSetAdminPassword(username, password);
  const user = await db.findUserByUsername(username);
  const ok = user && (await db.verifyPassword(user, password));
  const info = db.getInfo();

  console.log(
    JSON.stringify(
      {
        username,
        created: Boolean(result.created),
        updated: Boolean(result.updated),
        passwordMatches: Boolean(ok),
        db: info,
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
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
