/**
 * One-shot: init repo (if needed), commit, set remote, push to GitHub.
 * Usage: npm run git-push
 *
 * Prefers HTTPS (works with GitHub credential manager / token).
 * Override: set GIT_REMOTE=git@github.com:HPTech1331/novatrixiot.git
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const remote =
  process.env.GIT_REMOTE || "https://github.com/HPTech1331/novatrixiot.git";
const branch = "main";

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    cwd: root,
    encoding: "utf8",
    shell: false,
    ...opts,
  });
  const out = `${res.stdout || ""}${res.stderr || ""}`.trim();
  if (out) console.log(out);
  return res;
}

function hasGitDir() {
  return fs.existsSync(path.join(root, ".git"));
}

function main() {
  console.log("[git-setup] working in", root);

  const ver = run("git", ["--version"]);
  if (ver.status !== 0) {
    console.error("[git-setup] git is not installed or not on PATH");
    process.exit(1);
  }

  if (!hasGitDir()) {
    console.log("[git-setup] git init");
    const init = run("git", ["init"]);
    if (init.status !== 0) {
      console.error("[git-setup] git init failed");
      process.exit(1);
    }
  }

  run("git", ["branch", "-M", branch]);

  const remotes = run("git", ["remote"]);
  const remoteNames = (remotes.stdout || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (remoteNames.includes("origin")) {
    console.log("[git-setup] set-url origin →", remote);
    run("git", ["remote", "set-url", "origin", remote]);
  } else {
    console.log("[git-setup] add origin →", remote);
    run("git", ["remote", "add", "origin", remote]);
  }

  run("git", ["add", "-A"]);
  const status = run("git", ["status", "--porcelain"]);
  const dirty = (status.stdout || "").trim();

  if (dirty) {
    const msg =
      process.env.GIT_COMMIT_MSG ||
      "Update H2 Live Sensors: payload unwrap, clean DB, deploy checks";
    console.log("[git-setup] commit");
    run(
      "git",
      ["commit", "-m", msg],
      {
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: process.env.GIT_AUTHOR_NAME || "H2 Sensors",
          GIT_AUTHOR_EMAIL: process.env.GIT_AUTHOR_EMAIL || "h2@local",
          GIT_COMMITTER_NAME: process.env.GIT_COMMITTER_NAME || "H2 Sensors",
          GIT_COMMITTER_EMAIL: process.env.GIT_COMMITTER_EMAIL || "h2@local",
        },
      }
    );
  } else {
    console.log("[git-setup] nothing new to commit");
  }

  console.log("[git-setup] push -u origin", branch);
  let push = run("git", ["push", "-u", "origin", branch]);
  if (push.status !== 0) {
    console.log("[git-setup] plain push failed — trying --force-with-lease");
    push = run("git", ["push", "-u", "origin", branch, "--force-with-lease"]);
  }
  if (push.status !== 0) {
    console.error("[git-setup] push failed");
    console.error("Remote:", remote);
    console.error("Sign in to GitHub in Git Credential Manager, or run:");
    console.error("  git push -u origin main");
    process.exit(1);
  }

  console.log("[git-setup] OK → https://github.com/HPTech1331/novatrixiot");
  process.exit(0);
}

main();
