import { useEffect, useState } from "react";
import { useSocket } from "../context/SocketContext";

/** Spec §10.2: Render free tier can cold-start on the first request, so show a friendly
 * indicator instead of a silently frozen UI whenever the socket takes a moment to connect. */
export default function ConnectionBanner() {
  const { connectionState } = useSocket();
  const [showBanner, setShowBanner] = useState(false);

  useEffect(() => {
    if (connectionState === "connected") {
      setShowBanner(false);
      return;
    }
    const timer = setTimeout(() => setShowBanner(true), 2000);
    return () => clearTimeout(timer);
  }, [connectionState]);

  if (!showBanner || connectionState === "connected") return null;

  return (
    <div className="fixed inset-x-0 top-0 z-50 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-amber-950">
      Connecting to server... this can take up to a minute on the first visit.
    </div>
  );
}
