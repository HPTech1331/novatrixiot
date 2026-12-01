(() => {
  const form = document.getElementById("loginForm");
  const usernameEl = document.getElementById("username");
  const passwordEl = document.getElementById("password");
  const errorEl = document.getElementById("loginError");
  const btn = document.getElementById("loginBtn");

  async function alreadyLoggedIn() {
    try {
      const res = await fetch("/api/me", { credentials: "same-origin" });
      if (res.ok) {
        window.location.replace("/");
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

    try {
      const res = await fetch("/api/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: usernameEl.value.trim(),
          password: passwordEl.value,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Login failed");
      }

      window.location.replace("/");
    } catch (err) {
      errorEl.textContent = err.message || "Login failed";
      errorEl.hidden = false;
      btn.disabled = false;
      btn.textContent = "Sign in";
    }
  });
})();
