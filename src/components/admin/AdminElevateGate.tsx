import { FormEvent, useState } from "react";
import { ShieldAlert, Loader2 } from "lucide-react";

interface Props {
  onSubmit: (password: string) => Promise<void> | void;
  loading: boolean;
  error: string | null;
}

export function AdminElevateGate({ onSubmit, loading, error }: Props) {
  const [password, setPassword] = useState("");
  const handle = (e: FormEvent) => {
    e.preventDefault();
    if (!password) return;
    onSubmit(password);
  };
  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-950 text-neutral-100 px-4">
      <form
        onSubmit={handle}
        className="w-full max-w-sm rounded-lg border border-neutral-800 bg-neutral-900 p-6 shadow-2xl"
      >
        <div className="flex items-center gap-2 mb-1">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-widest text-red-400 bg-red-500/10 border border-red-500/30 px-1.5 py-0.5 rounded">
            <ShieldAlert className="h-3 w-3" /> Admin Mode
          </span>
        </div>
        <h1 className="text-base font-semibold tracking-tight">Confirm your identity</h1>
        <p className="text-xs text-neutral-400 mt-1 mb-4">
          Re-enter your password to start a 30-minute admin session.
        </p>
        <label className="block text-[11px] uppercase tracking-wider text-neutral-500 mb-1">Password</label>
        <input
          autoFocus
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full h-9 rounded-md bg-neutral-950 border border-neutral-800 px-3 text-sm focus:border-neutral-600 focus:outline-none"
        />
        {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
        <button
          type="submit"
          disabled={loading || !password}
          className="mt-4 w-full h-9 rounded-md bg-neutral-100 text-neutral-900 text-sm font-medium hover:bg-white disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
        >
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Enter admin panel
        </button>
        <a href="/inbox" className="block mt-3 text-center text-[11px] text-neutral-500 hover:text-neutral-300">
          Cancel and return to Sotas
        </a>
      </form>
    </div>
  );
}
