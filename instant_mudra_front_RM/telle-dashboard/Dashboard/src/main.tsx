import { createRoot } from "react-dom/client";
import App from "./app/App.tsx";
import "./styles/index.css";

// Auto-capture SSO tokens from URL query parameters (e.g. ?telecaller_token=... or ?telecaller_user={...})
if (typeof window !== "undefined") {
  try {
    const params = new URLSearchParams(window.location.search);
    let urlToken = params.get('telecaller_token') || params.get('token') || params.get('auth_token') || params.get('access_token');
    let userObj: any = null;

    const rawUser = params.get('telecaller_user') || params.get('user') || params.get('data');
    if (rawUser) {
      try {
        userObj = JSON.parse(rawUser);
        if (userObj && userObj.token && !urlToken) {
          urlToken = userObj.token;
        }
      } catch (_) {}
    }

    if (urlToken) {
      localStorage.setItem('telecaller_token', urlToken);
      sessionStorage.setItem('telecaller_token', urlToken);
      localStorage.setItem('telecaller_authenticated', 'true');
      sessionStorage.setItem('telecaller_authenticated', 'true');
      localStorage.setItem('friendlysalary-auth', urlToken);
      sessionStorage.setItem('friendlysalary-auth', urlToken);

      // Parse JWT payload if possible
      if (!userObj) {
        try {
          const parts = urlToken.split('.');
          if (parts.length === 3) {
            userObj = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
          }
        } catch (_) {}
      }

      if (userObj) {
        localStorage.setItem('telecaller_user', JSON.stringify(userObj));
        sessionStorage.setItem('telecaller_user', JSON.stringify(userObj));
      }

      // Clean query params from URL
      try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('telecaller_token');
        cleanUrl.searchParams.delete('telecaller_user');
        cleanUrl.searchParams.delete('user');
        cleanUrl.searchParams.delete('token');
        cleanUrl.searchParams.delete('auth_token');
        cleanUrl.searchParams.delete('access_token');
        window.history.replaceState({}, document.title, cleanUrl.toString());
      } catch (_) {}
    }
  } catch (_) {}

  // Unregister any stale service workers to prevent cached old JS bundles
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const registration of registrations) {
        registration.unregister();
      }
    }).catch(() => {});
  }
}

createRoot(document.getElementById("root")!).render(<App />);