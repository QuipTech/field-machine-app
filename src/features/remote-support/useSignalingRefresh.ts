import { useCallback, useEffect, useRef } from 'react';
import getRemoteMediaConnection, { type RemoteMediaConnection } from '../../services/getRemoteMediaConnection';
import recordSessionDiagnostic from '../connection/sessionDiagnostics';

const REFRESH_TIMEOUT_MS = 10000;

// Fetches a fresh signed signaling URL for the running session. The screen
// picker page cannot hold the device token, so it asks the app. The reply is
// null when the request failed (offline, 503, ...): the page backs off and asks again.
const useSignalingRefresh = (deviceToken: string, sessionId: string) => {
  const inFlight = useRef<AbortController>(undefined);
  const isStopped = useRef(false);
  useEffect(() => {
    isStopped.current = false;
    return () => {
      isStopped.current = true;
      inFlight.current?.abort();
      inFlight.current = undefined;
    };
  }, [deviceToken, sessionId]);
  return useCallback((deliver: (connection: RemoteMediaConnection | null) => void) => {
    if (inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller;
    const timeout = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS);
    getRemoteMediaConnection(deviceToken, sessionId, controller.signal, status => {
      recordSessionDiagnostic('remote:connection', `refresh_http_${status}`);
    })
      .then(connection => (isStopped.current ? undefined : deliver(connection)))
      .catch(() => (isStopped.current ? undefined : deliver(null)))
      .finally(() => {
        clearTimeout(timeout);
        if (inFlight.current === controller) inFlight.current = undefined;
      });
  }, [deviceToken, sessionId]);
};

export default useSignalingRefresh;
