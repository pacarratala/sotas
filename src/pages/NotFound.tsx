import { useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";

const NotFound = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [seconds, setSeconds] = useState(3);

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    if (seconds <= 0) {
      navigate("/inbox", { replace: true });
      return;
    }
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center space-y-4">
        <h1 className="text-5xl font-bold text-foreground">404</h1>
        <p className="text-lg text-muted-foreground">This page doesn't exist.</p>
        <p className="text-sm text-muted-foreground">
          Redirecting to Inbox in {seconds}s…
        </p>
        <button
          onClick={() => navigate("/inbox", { replace: true })}
          className="text-primary underline hover:text-primary/80 text-sm"
        >
          Go to Inbox now
        </button>
      </div>
    </div>
  );
};

export default NotFound;
