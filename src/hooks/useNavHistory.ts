import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

const NAV_ROUTES = ["/inbox", "/today", "/upcoming"];
const STACK_KEY = "nav-stack";
const MAX_STACK = 10;

function readStack(): string[] {
  try {
    const raw = sessionStorage.getItem(STACK_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function writeStack(stack: string[]) {
  try {
    sessionStorage.setItem(STACK_KEY, JSON.stringify(stack.slice(-MAX_STACK)));
  } catch {
    /* ignore */
  }
}

/**
 * Tracks navigation between top-level list routes so a "Back" button can return
 * to the previously visited list. Detects user-initiated nav vs. pop (browser back).
 */
export function useNavHistoryTracker() {
  const { pathname } = useLocation();
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (!NAV_ROUTES.includes(pathname)) {
      lastPath.current = pathname;
      return;
    }
    if (lastPath.current === pathname) return;

    const stack = readStack();
    // If user navigated back to the previous entry, pop instead of pushing a duplicate
    const prev = stack[stack.length - 2];
    if (prev === pathname) {
      stack.pop();
    } else if (stack[stack.length - 1] !== pathname) {
      stack.push(pathname);
    }
    writeStack(stack);
    lastPath.current = pathname;
  }, [pathname]);
}

/**
 * Returns the previous list route (if any) and a function to navigate back to it.
 */
export function useNavBack() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const stack = readStack();
  const idx = stack.lastIndexOf(pathname);
  const prev = idx > 0 ? stack[idx - 1] : stack.length > 0 && stack[stack.length - 1] !== pathname ? stack[stack.length - 1] : null;

  const goBack = () => {
    if (!prev) return;
    // Pop current entry from stack so we don't loop
    const newStack = stack.slice(0, idx === -1 ? stack.length : idx);
    writeStack(newStack);
    navigate(prev);
  };

  return { prev, goBack, canGoBack: !!prev };
}
