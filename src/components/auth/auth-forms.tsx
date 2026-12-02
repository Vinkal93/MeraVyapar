"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from "firebase/auth";
import { Building2, Lock, LogIn, Mail, Sparkles, User, UserPlus } from "lucide-react";

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}
import { SITE_CONFIG } from "@/config/site";
import {
  firebaseAuth,
  googleProvider,
  initFirebaseAnalytics,
} from "@/lib/firebase-client";

function formatFirebaseError(err: unknown): string {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = String((err as { code: string }).code);
    switch (code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Invalid email or password.";
      case "auth/email-already-in-use":
        return "An account with this email already exists.";
      case "auth/weak-password":
        return "Password should be at least 6 characters.";
      case "auth/popup-closed-by-user":
        return "Sign-in popup was closed before completing.";
      case "auth/operation-not-allowed":
        return "This sign-in method is not enabled in Firebase Console yet.";
      default:
        return "Authentication failed. Please try again.";
    }
  }
  return err instanceof Error ? err.message : "Authentication failed.";
}

async function exchangeFirebaseToken(
  idToken: string,
  extra?: { name?: string; businessName?: string }
) {
  const res = await fetch("/api/auth/firebase", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken, ...extra }),
  });
  const text = await res.text();
  let data: { error?: string; redirectTo?: string } = {};
  if (text) {
    try {
      data = JSON.parse(text) as { error?: string; redirectTo?: string };
    } catch {
      // Non-JSON response body from proxy/server
    }
  }
  if (!res.ok) {
    throw new Error(
      data.error ?? `Workspace login failed (HTTP ${res.status}).`
    );
  }
  return data.redirectTo ?? "/dashboard";
}

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    initFirebaseAnalytics().catch(() => {});
  }, []);

  async function handleFirebaseLogin(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const cred = await signInWithEmailAndPassword(
        firebaseAuth,
        email.trim(),
        password
      );
      const idToken = await cred.user.getIdToken();
      const redirectTo = await exchangeFirebaseToken(idToken);
      router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    if (loading) return;
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const cred = await signInWithPopup(firebaseAuth, googleProvider);
      const idToken = await cred.user.getIdToken();
      const redirectTo = await exchangeFirebaseToken(idToken);
      router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword() {
    if (!email.trim()) {
      setError("Enter your email address above to receive a reset link.");
      return;
    }
    setError(null);
    setNotice(null);
    try {
      await sendPasswordResetEmail(firebaseAuth, email.trim());
      setNotice("Password reset email sent. Check your inbox.");
    } catch (err) {
      setError(formatFirebaseError(err));
    }
  }

  async function handleDemoLogin() {
    if (loading) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "demo@meravyapar.in",
          password: "Demo@1234",
        }),
      });
      const data = (await res.json()) as { error?: string; redirectTo?: string };
      if (!res.ok) {
        setError(data.error ?? "Demo login failed.");
        return;
      }
      router.push(data.redirectTo ?? "/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleFirebaseLogin} className="mt-6 space-y-4">
      {error && (
        <div className="rounded-xl border border-[#FEE2E2] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#EF4444]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-[#D1FAE5] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#10B981]">
          {notice}
        </div>
      )}

      <div>
        <label
          htmlFor="login-email"
          className="block text-xs font-semibold text-[#171C31] mb-1.5"
        >
          Email Address
        </label>
        <div className="relative">
          <Mail
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8A94A6]"
            aria-hidden="true"
          />
          <input
            id="login-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@business.in"
            className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] pl-10 pr-3.5 text-sm text-[#171C31] placeholder:text-[#8A94A6] focus:border-[#3978F6] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label
            htmlFor="login-password"
            className="block text-xs font-semibold text-[#171C31]"
          >
            Password
          </label>
          <button
            type="button"
            onClick={handleForgotPassword}
            className="text-[11px] font-semibold text-[#3978F6] hover:underline cursor-pointer"
          >
            Forgot password?
          </button>
        </div>
        <div className="relative">
          <Lock
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8A94A6]"
            aria-hidden="true"
          />
          <input
            id="login-password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] pl-10 pr-3.5 text-sm text-[#171C31] placeholder:text-[#8A94A6] focus:border-[#3978F6] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#171C31] px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#252C49] disabled:opacity-60 cursor-pointer"
      >
        <LogIn className="h-4 w-4" aria-hidden="true" />
        <span>{loading ? "Signing in..." : "Sign In to Dashboard"}</span>
      </button>

      <button
        type="button"
        disabled={loading}
        onClick={handleGoogleLogin}
        className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[#DCE3F0] bg-white px-5 text-sm font-semibold text-[#171C31] transition-colors hover:bg-[#F7F9FF] disabled:opacity-60 cursor-pointer"
      >
        <GoogleIcon />
        <span>Continue with Google</span>
      </button>

      <div className="rounded-xl border border-[#EAECF0] bg-[#F7F9FF] p-3 text-center">
        <p className="text-[11px] text-[#667085]">
          Demo Store Account:{" "}
          <span className="font-semibold text-[#172033]">
            demo@meravyapar.in
          </span>{" "}
          / <span className="font-semibold text-[#172033]">Demo@1234</span>
        </p>
        <button
          type="button"
          disabled={loading}
          onClick={handleDemoLogin}
          className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#3478F6] hover:underline cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Use Demo Store Credentials →</span>
        </button>
      </div>

      <p className="pt-2 text-center text-xs text-[#68738A]">
        New to {SITE_CONFIG.name}?{" "}
        <Link
          href={SITE_CONFIG.routes.signup}
          className="font-semibold text-[#3978F6] hover:underline"
        >
          Start Free Trial
        </Link>
      </p>
    </form>
  );
}

export function SignupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    initFirebaseAnalytics().catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      const cred = await createUserWithEmailAndPassword(
        firebaseAuth,
        email.trim(),
        password
      );
      await updateProfile(cred.user, { displayName: name.trim() });
      const idToken = await cred.user.getIdToken();
      const redirectTo = await exchangeFirebaseToken(idToken, {
        name: name.trim(),
        businessName: businessName.trim(),
      });
      router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignup() {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const cred = await signInWithPopup(firebaseAuth, googleProvider);
      const idToken = await cred.user.getIdToken();
      const redirectTo = await exchangeFirebaseToken(idToken, {
        businessName: businessName.trim() || undefined,
      });
      router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      {error && (
        <div className="rounded-xl border border-[#FEE2E2] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#EF4444]">
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="signup-name"
          className="block text-xs font-semibold text-[#171C31] mb-1.5"
        >
          Your Full Name
        </label>
        <div className="relative">
          <User
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8A94A6]"
            aria-hidden="true"
          />
          <input
            id="signup-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Rajesh Sharma"
            className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] pl-10 pr-3.5 text-sm text-[#171C31] placeholder:text-[#8A94A6] focus:border-[#3978F6] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="signup-business"
          className="block text-xs font-semibold text-[#171C31] mb-1.5"
        >
          Business Name
        </label>
        <div className="relative">
          <Building2
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8A94A6]"
            aria-hidden="true"
          />
          <input
            id="signup-business"
            type="text"
            required
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="Sharma General Store"
            className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] pl-10 pr-3.5 text-sm text-[#171C31] placeholder:text-[#8A94A6] focus:border-[#3978F6] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="signup-email"
          className="block text-xs font-semibold text-[#171C31] mb-1.5"
        >
          Email Address
        </label>
        <div className="relative">
          <Mail
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8A94A6]"
            aria-hidden="true"
          />
          <input
            id="signup-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@business.in"
            className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] pl-10 pr-3.5 text-sm text-[#171C31] placeholder:text-[#8A94A6] focus:border-[#3978F6] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="signup-password"
          className="block text-xs font-semibold text-[#171C31] mb-1.5"
        >
          Password (min 6 characters)
        </label>
        <div className="relative">
          <Lock
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8A94A6]"
            aria-hidden="true"
          />
          <input
            id="signup-password"
            type="password"
            minLength={6}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Create a password"
            className="h-11 w-full rounded-xl border border-[#DCE3F0] bg-[#FAFBFD] pl-10 pr-3.5 text-sm text-[#171C31] placeholder:text-[#8A94A6] focus:border-[#3978F6] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#171C31] px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#252C49] disabled:opacity-60 cursor-pointer"
      >
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        <span>{loading ? "Creating workspace..." : "Create Account & Open Dashboard"}</span>
      </button>

      <button
        type="button"
        disabled={loading}
        onClick={handleGoogleSignup}
        className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[#DCE3F0] bg-white px-5 text-sm font-semibold text-[#171C31] transition-colors hover:bg-[#F7F9FF] disabled:opacity-60 cursor-pointer"
      >
        <GoogleIcon />
        <span>Sign up with Google</span>
      </button>

      <p className="pt-2 text-center text-xs text-[#68738A]">
        Already have an account?{" "}
        <Link
          href={SITE_CONFIG.routes.login}
          className="font-semibold text-[#3978F6] hover:underline"
        >
          Login
        </Link>
      </p>
    </form>
  );
}
