(() => {
  const form = document.getElementById("loginForm");
  const usernameEl = document.getElementById("username");
  const passwordEl = document.getElementById("password");
  const errorEl = document.getElementById("loginError");
  const btn = document.getElementById("loginBtn");
  const DASHBOARD = "/app";

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  async function alreadyLoggedIn() {
    try {
      const res = await fetch("/api/me", { credentials: "same-origin" });
      if (res.ok) {
        window.location.replace(DASHBOARD);
      }
    } catch {
      /* server may be down */
    }
  }

  alreadyLoggedIn();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorEl.hidden = true;
    btn.disabled = true;
    btn.textContent = "Signing in…";

    const username = usernameEl.value.trim();
    const password = passwordEl.value;

    if (!username || !password) {
      showError("Enter username and password");
      btn.disabled = false;
      btn.textContent = "Sign in";
      return;
    }

    try {
      // Quick server check so "static host / wrong URL" is obvious
      try {
        const health = await fetch("/api/health", { credentials: "same-origin" });
        if (!health.ok) {
          throw new Error("Server health check failed. Use npm start (not a static file open).");
        }
      } catch (healthErr) {
        if (String(healthErr.message || "").includes("npm start")) throw healthErr;
        throw new Error(
          "Cannot reach /api/health. Open http://localhost:3000 after npm start (not file://)."
        );
      }

      const res = await fetch("/api/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Login failed (${res.status})`);
      }

      if (!data.ok) {
        throw new Error(data.error || "Login failed");
      }

      window.location.replace(DASHBOARD);
    } catch (err) {
      showError(err.message || "Login failed");
      btn.disabled = false;
      btn.textContent = "Sign in";
    }
  });
})();
