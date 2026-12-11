import { useEffect } from 'react';
import openScreenPickerOrigin from '../../native/openScreenPickerOrigin.windows';
import getRemoteMediaConnection from '../../services/getRemoteMediaConnection';
import type { RemoteMediaConnection } from '../../services/getRemoteMediaConnection';
import requestStreamingResponse from '../../services/requestStreamingResponse.windows';
import recordSessionDiagnostic from '../connection/sessionDiagnostics';
import screenPeerPage from './screenPeerPage';

interface Options {
  deviceToken: string;
  sessionId: string;
  attempt: number;
  setPage: (page: { url: string; connection: RemoteMediaConnection }) => void;
  setError: (message: string) => void;
  setPreparation: (message: string) => void;
}

// Fetches the streaming credentials and opens the local picker origin, once per attempt.
const usePagePreparation = ({ deviceToken, sessionId, attempt, setPage, setError, setPreparation }: Options) => {
  useEffect(() => {
    const controller = new AbortController();
    let stopped = false;
    let settled = false;
    let stage: 'connection' | 'picker' = 'connection';
    recordSessionDiagnostic('remote:connection', 'request_started');
    const timeout = setTimeout(() => {
      stopped = true;
      settled = true;
      controller.abort();
      recordSessionDiagnostic(`remote:${stage}`, 'preparation_timeout');
      setError(stage === 'connection'
        ? 'The streaming connection API did not finish responding.'
        : 'Windows did not finish starting the local screen picker.');
    }, 10000);
    const startedAt = Date.now();
    getRemoteMediaConnection(deviceToken, sessionId, controller.signal, status => {
      recordSessionDiagnostic('remote:connection', `http_${status}`);
    }, requestStreamingResponse, (step, elapsed) => {
      recordSessionDiagnostic('remote:connection', `${step}_after_${elapsed}_ms`);
    })
      .then(async connection => {
        if (stopped) {
          return;
        }
        const elapsed = Date.now() - startedAt;
        recordSessionDiagnostic('remote:connection', `validated_after_${elapsed}_ms`);
        if (elapsed >= 10000) {
          throw new Error('The streaming credentials arrived after the preparation deadline. Retry screen sharing.');
        }
        recordSessionDiagnostic('remote:connection', 'response_validated');
        stage = 'picker';
        setPreparation('Starting the Windows screen picker…');
        recordSessionDiagnostic('remote:picker', 'opening_local_origin');
        const url = await openScreenPickerOrigin(screenPeerPage);
        if (!stopped) {
          recordSessionDiagnostic('remote:picker', 'local_origin_ready');
          setPage({ url, connection });
        }
      })
      .catch((failure: unknown) => {
        if (!stopped) {
          recordSessionDiagnostic(`remote:${stage}`, 'preparation_failed');
          setError(failure instanceof Error ? failure.message : 'Could not prepare the screen picker.');
        }
      })
      .finally(() => {
        settled = true;
        clearTimeout(timeout);
      });
    return () => {
      stopped = true;
      if (!settled) {
        recordSessionDiagnostic(`remote:${stage}`, 'preparation_cancelled');
      }
      clearTimeout(timeout);
      controller.abort();
    };
  }, [deviceToken, sessionId, attempt, setPage, setError, setPreparation]);
};

export default usePagePreparation;
