import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { type ScreenProps } from '../shared';
import { HostModals } from './Modals';
import { MoneyTab } from './MoneyTab';
import { OverviewTab } from './OverviewTab';
import { PropertiesTab } from './PropertiesTab';
import { S } from './theme';
import { type HostModal, deriveHostState } from './types';

export default function HostScreen({
  tab,
  data,
  mutate,
  busy,
  message,
}: ScreenProps) {
  const [modal, setModal] = useState<HostModal | null>(null);
  const state = useMemo(() => deriveHostState(data), [data]);

  return (
    <View style={S.screen}>
      {tab === 'Properties' ? (
        <PropertiesTab
          state={state}
          busy={busy}
          mutate={mutate}
          openModal={setModal}
          message={message}
        />
      ) : tab === 'Money' ? (
        <MoneyTab state={state} openModal={setModal} />
      ) : (
        <OverviewTab state={state} openModal={setModal} />
      )}

      <HostModals
        modal={modal}
        state={state}
        busy={busy}
        mutate={mutate}
        message={message}
        onClose={() => setModal(null)}
        onSwitch={setModal}
      />
    </View>
  );
}
