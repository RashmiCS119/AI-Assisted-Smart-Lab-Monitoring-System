import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertCircle, LogIn } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import logo from "@/assets/labmonitor-logo.png";
import { Button } from "@/components/common/Button";
import { StatusDot } from "@/components/common/StatusBadge";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Instructor Sign In — LabMonitor" },
      {
        name: "description",
        content:
          "Sign in to LabMonitor, the centralized laboratory monitoring system for programming labs.",
      },
      { property: "og:title", content: "Instructor Sign In — LabMonitor" },
      {
        property: "og:description",
        content:
          "Sign in to LabMonitor, the centralized laboratory monitoring system for programming labs.",
      },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const { login, isAuthenticated, ready } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState("instructor@lab.edu");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && isAuthenticated) void navigate({ to: "/dashboard", replace: true });
  }, [ready, isAuthenticated, navigate]);

  const usernameInvalid = touched && username.trim().length === 0;
  const passwordInvalid = touched && password.length === 0;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setError(null);
    if (!username.trim() || !password) return;

    setSubmitting(true);
    try {
      await login({ username: username.trim(), password, rememberMe: remember });
      void navigate({ to: "/dashboard", replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to connect to LabMonitor server",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-lowest p-4">
      <div className="w-full max-w-md">
        <div className="mb-4 flex items-center gap-3">
          <img
            src={logo}
            alt="LabMonitor logo"
            width={40}
            height={40}
            className="h-10 w-10 object-contain"
          />
          <div>
            <h1 className="font-mono text-[20px] font-bold tracking-tight text-foreground">
              LabMonitor
            </h1>
            <p className="label-code text-muted-foreground">
              Centralized Laboratory Monitoring System
            </p>
          </div>
        </div>

        <form onSubmit={onSubmit} className="panel flex flex-col gap-4 p-5" noValidate>
          <div className="flex items-center justify-between border-b border-outline pb-3">
            <span className="label-code font-bold text-foreground">
              Instructor sign in
            </span>
            <span className="flex items-center gap-1.5 label-code text-muted-foreground">
              <StatusDot tone="online" /> Server online
            </span>
          </div>

          {error ? (
            <p
              role="alert"
              className="flex items-center gap-2 border border-danger-strong bg-danger-strong/10 px-3 py-2 label-code text-danger"
            >
              <AlertCircle size={14} /> {error}
            </p>
          ) : null}

          <Field
            id="username"
            label="Username / Email"
            value={username}
            onChange={setUsername}
            invalid={usernameInvalid}
            error="Username is required"
            autoComplete="username"
          />
          <Field
            id="password"
            label="Password"
            type="password"
            value={password}
            onChange={setPassword}
            invalid={passwordInvalid}
            error="Password is required"
            autoComplete="current-password"
          />

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 label-code text-muted-foreground">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-3.5 w-3.5 accent-[var(--primary)]"
              />
              Remember me
            </label>
            <button
              type="button"
              onClick={() =>
                setError("Password recovery is handled by your lab administrator.")
              }
              className="label-code text-secondary hover:underline"
            >
              Forgot password?
            </button>
          </div>

          <Button type="submit" variant="primary" size="lg" disabled={submitting}>
            <LogIn size={14} />
            {submitting ? "Authenticating…" : "Sign in"}
          </Button>

          <p className="label-code text-muted-foreground">
            Demo build: any password of 4+ characters signs in. Backend
            authentication will be provided by the Spring Boot service.
          </p>
        </form>
      </div>
    </div>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  invalid,
  error,
  type = "text",
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  invalid: boolean;
  error: string;
  type?: string;
  autoComplete?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="label-code text-muted-foreground">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        autoComplete={autoComplete}
        aria-invalid={invalid}
        onChange={(e) => onChange(e.target.value)}
        className={`border bg-surface-lowest px-3 py-2 font-mono text-[13px] text-foreground outline-none focus:border-secondary ${
          invalid ? "border-danger-strong" : "border-outline-strong"
        }`}
      />
      {invalid ? <p className="label-code text-danger">{error}</p> : null}
    </div>
  );
}
