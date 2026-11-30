import React from 'react';
import { Text, TextInput } from 'react-native';
import { act, create } from 'react-test-renderer';
import TabletAccessCard from './TabletAccessCard';
import useTabletAccessStore from './useTabletAccessStore';

jest.mock('../../native/TabletAccessStore', () => ({ isSupported: true }));
jest.mock('../../native/createTabletPassword', () => jest.fn());

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const base = { version: 1 as const, fieldId: '482915307', tabletToken: 'a'.repeat(43) };

const render = (password?: string) => {
  useTabletAccessStore.setState({ phase: 'waiting', record: { ...base, password } });
  let view: ReturnType<typeof create> | undefined;
  act(() => { view = create(<TabletAccessCard />); });
  const texts = view?.root.findAllByType(Text).map(node => node.props.children) ?? [];
  const inputs = view?.root.findAllByType(TextInput) ?? [];
  act(() => view?.unmount());
  return { texts, inputs };
};

test('a disconnected tablet shows its password and the change option', () => {
  const { texts, inputs } = render('Rk7p-Q2mW-x9tH');
  expect(texts).toContain('Rk7p-Q2mW-x9tH');
  expect(inputs).toHaveLength(1);
});

test('a tablet with no saved password can still set one', () => {
  const { texts, inputs } = render();
  expect(texts).toContain('Not saved on this tablet');
  expect(inputs).toHaveLength(1);
});
