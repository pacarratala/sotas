import { useEffect, useState } from "react";
import { offlineQueue } from "@/lib/offlineQueue";

export interface NetworkStatusState {
  online: boolean;
  pending: number;
  flushing: boolean;
}

export function useNetworkStatus(): NetworkStatusState {
  const [state, setState] = useState<NetworkStatusState>({
    online: typeof navigator !== "undefined" ? navigator.onLine : true,
    pending: 0,
    flushing: false,
  });

  useEffect(() => {
    return offlineQueue.subscribe(setState);
  }, []);

  return state;
}
