import { useEffect, useRef } from 'react';

/**
 * Starts sharing once each time the peer becomes ready. A failed or declined
 * capture is not retried automatically, which would loop the Android dialog.
 * The returned setter arms or disarms the next ready state.
 */
const useAutoShare = (isReady: boolean, share: () => void) => {
  const isArmed = useRef(true);
  useEffect(() => {
    if (!isReady || !isArmed.current) return;
    isArmed.current = false;
    share();
  });
  return (shouldAutoShare: boolean) => {
    isArmed.current = shouldAutoShare;
  };
};

export default useAutoShare;
