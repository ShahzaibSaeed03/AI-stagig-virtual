import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Screen, Title } from '../src/ui';
import { useAuth } from '../src/store';

export default function Splash() {
  const [ready, setReady] = useState(useAuth.persist.hasHydrated());
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const token = useAuth((state) => state.accessToken);

  useEffect(() => {
    const unsub = useAuth.persist.onFinishHydration(() => setReady(true));
    if (useAuth.persist.hasHydrated()) setReady(true);
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!ready) return;
    AsyncStorage.getItem('vs-onboarded').then((value) => setOnboarded(value === '1'));
  }, [ready]);

  if (!ready || onboarded === null) {
    return (
      <Screen>
        <Title subtitle="Preparing the studio">Atelier</Title>
        <Text style={{ color: '#6F675E' }}>Virtual staging for listings that still feel empty.</Text>
      </Screen>
    );
  }
  if (!onboarded) return <Redirect href="/onboarding" />;
  if (!token) return <Redirect href="/login" />;
  return <Redirect href="/(app)" />;
}
