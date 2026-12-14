import { createBrowserRouter, Navigate, useRouteError } from "react-router";
import { Root } from "./components/Root";
import { Login } from "./components/Login";
import { Dashboard } from "./components/Dashboard";
import { Profile } from "./components/Profile";
import { storage } from "./utils/storage";

function RouteErrorBoundary() {
  const error = useRouteError() as any;
  return (
    <div className="min-h-screen bg-[#070114] text-white flex flex-col items-center justify-center p-6 text-center">
      <div className="w-16 h-16 rounded-2xl bg-fuchsia-500/10 border border-fuchsia-500/30 flex items-center justify-center mb-4 text-2xl shadow-lg shadow-fuchsia-500/20">
        ⚡
      </div>
      <h2 className="text-xl font-black tracking-tight mb-2">Something went wrong</h2>
      <p className="text-xs text-slate-400 max-w-xs mb-6">
        {error?.message || "An unexpected error occurred while loading this view."}
      </p>
      <div className="flex gap-3">
        <button
          onClick={() => window.location.reload()}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 text-white font-bold text-xs shadow-lg shadow-fuchsia-600/30 active:scale-95 transition-all"
        >
          Reload App
        </button>
        <button
          onClick={() => {
            storage.clearAll();
            window.location.href = "/";
          }}
          className="px-5 py-2.5 rounded-xl bg-white/10 border border-white/10 text-slate-300 font-bold text-xs active:scale-95 transition-all"
        >
          Reset Session
        </button>
      </div>
    </div>
  );
}

function HomeRoute() {
  if (storage.isSessionValid()) {
    return <Navigate to="/dashboard" replace />;
  }
  return <Login />;
}

export const router = createBrowserRouter([
  {
    path: "/",
    Component: Root,
    ErrorBoundary: RouteErrorBoundary,
    children: [
      { index: true, Component: HomeRoute },
      { path: "dashboard", Component: Dashboard },
      { path: "profile", Component: Profile },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);