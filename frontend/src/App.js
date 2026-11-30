import { useEffect, useRef } from "react";
import "@/App.css";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";

import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";

import { AuthProvider, useAuth } from "@/context/AuthContext";
import { QuickAddProvider } from "@/context/QuickAdd";

import { api } from "@/lib/api";

import AppShell from "@/components/AppShell";

import Landing from "@/pages/Landing";
import Dashboard from "@/pages/Dashboard";
import Customers from "@/pages/Customers";
import CustomerDetail from "@/pages/CustomerDetail";
import Events from "@/pages/Events";
import Orders from "@/pages/Orders";
import Reminders from "@/pages/Reminders";
import Analytics from "@/pages/Analytics";
import Insights from "@/pages/Insights";
import Billing from "@/pages/Billing";
import Settings from "@/pages/Settings";
import MoreMenu from "@/pages/MoreMenu";
import RequestAccess from "@/pages/RequestAccess";
import AccessRequests from "@/pages/AccessRequests";

const Splash = () => (
  <div
    className="soft-bg grid min-h-screen place-items-center"
    data-testid="app-loading"
  >
    <img
      src="/icon-192.png"
      alt=""
      className="h-14 w-14 animate-pulse rounded-2xl"
    />
  </div>
);

function AuthCallback() {
  const done = useRef(false);
  const nav = useNavigate();
  const { setSession } = useAuth();

  useEffect(() => {
    if (done.current) return;

    done.current = true;

    const sid = new URLSearchParams(
      window.location.hash.slice(1)
    ).get("session_id");

    api
      .post("/auth/session", {
        session_id: sid,
      })
      .then(({ data }) => {
        setSession(data);

        window.history.replaceState(
          null,
          "",
          "/dashboard"
        );

        nav("/dashboard", {
          replace: true,
        });
      })
      .catch(() =>
        nav("/", {
          replace: true,
        })
      );
  }, [nav, setSession]);

  return <Splash />;
}

function Protected({
  children,
  ownerOnly,
}) {
  const { loading, user, isOwner } =
    useAuth();

  if (loading) return <Splash />;

  if (!user)
    return <Navigate to="/" replace />;

  if (ownerOnly && !isOwner)
    return (
      <Navigate
        to="/dashboard"
        replace
      />
    );

  return children;
}

function PublicOnly({ children }) {
  const { loading, user } = useAuth();

  if (loading) return <Splash />;

  return user ? (
    <Navigate
      to="/dashboard"
      replace
    />
  ) : (
    children
  );
}

function AppRouter() {
  const location = useLocation();

  if (
    location.hash?.includes(
      "session_id="
    )
  ) {
    return <AuthCallback />;
  }

  return (
    <Routes>
      <Route
        path="/"
        element={
          <PublicOnly>
            <Landing />
          </PublicOnly>
        }
      />

      <Route
        path="/request-access"
        element={
          <PublicOnly>
            <RequestAccess />
          </PublicOnly>
        }
      />

      <Route
        element={
          <Protected>
            <QuickAddProvider>
              <AppShell />
            </QuickAddProvider>
          </Protected>
        }
      >
        <Route
          path="/dashboard"
          element={<Dashboard />}
        />

        <Route
          path="/customers"
          element={<Customers />}
        />

        <Route
          path="/customers/:id"
          element={<CustomerDetail />}
        />

        <Route
          path="/events"
          element={<Events />}
        />

        <Route
          path="/orders"
          element={<Orders />}
        />

        <Route
          path="/reminders"
          element={<Reminders />}
        />

        <Route
          path="/analytics"
          element={
            <Protected ownerOnly>
              <Analytics />
            </Protected>
          }
        />

        <Route
          path="/insights"
          element={
            <Protected ownerOnly>
              <Insights />
            </Protected>
          }
        />

        <Route
          path="/billing"
          element={
            <Protected ownerOnly>
              <Billing />
            </Protected>
          }
        />

        <Route
          path="/access-requests"
          element={
            <Protected ownerOnly>
              <AccessRequests />
            </Protected>
          }
        />

        <Route
          path="/settings"
          element={<Settings />}
        />

        <Route
          path="/menu"
          element={<MoreMenu />}
        />
      </Route>

      <Route
        path="*"
        element={
          <Navigate
            to="/"
            replace
          />
        }
      />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
    >
      <AuthProvider>
        <BrowserRouter>
          <AppRouter />
        </BrowserRouter>

        <Toaster
          position="top-center"
          richColors
        />
      </AuthProvider>
    </ThemeProvider>
  );
}