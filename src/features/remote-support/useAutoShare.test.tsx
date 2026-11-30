import React from 'react';
import { act, create } from 'react-test-renderer';
import useAutoShare from './useAutoShare';

type SetAutoShare = ReturnType<typeof useAutoShare>;

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const share = jest.fn();
let setAutoShare: SetAutoShare = () => undefined;
const Probe = ({ isReady }: { isReady: boolean }) => {
  setAutoShare = useAutoShare(isReady, share);
  return null;
};

test('shares once per ready state and only again when re-armed', () => {
  let view: ReturnType<typeof create> | undefined;
  act(() => { view = create(<Probe isReady={false} />); });
  expect(share).not.toHaveBeenCalled();
  act(() => view?.update(<Probe isReady />));
  expect(share).toHaveBeenCalledTimes(1);
  // A declined capture returns to ready: no automatic retry.
  act(() => view?.update(<Probe isReady={false} />));
  act(() => view?.update(<Probe isReady />));
  expect(share).toHaveBeenCalledTimes(1);
  // Stop sharing keeps it off; Retry arms it again.
  setAutoShare(false);
  act(() => view?.update(<Probe isReady />));
  expect(share).toHaveBeenCalledTimes(1);
  setAutoShare(true);
  act(() => view?.update(<Probe isReady />));
  expect(share).toHaveBeenCalledTimes(2);
  act(() => view?.unmount());
});
