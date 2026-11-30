import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { api } from '../../src/api';
import { useAuth } from '../../src/store';
import { Button, ErrorNote, Field, Screen, Title } from '../../src/ui';

export default function Profile() {
  const router = useRouter();
  const auth = useAuth();
  const client = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<any>('/users/me') });
  const [firstName, setFirstName] = useState(auth.user?.firstName || '');
  const [lastName, setLastName] = useState(auth.user?.lastName || '');
  const save = useMutation({
    mutationFn: () => api<any>('/users/me', { method: 'PATCH', body: JSON.stringify({ firstName, lastName }) }),
    onSuccess: (user) => { auth.setUser({ ...auth.user!, ...user }); client.invalidateQueries({ queryKey: ['me'] }); },
  });
  return (
    <Screen>
      <Title subtitle={me.data?.email || auth.user?.email || ''}>Profile</Title>
      <Field label="First name" value={firstName} onChangeText={setFirstName} />
      <Field label="Last name" value={lastName} onChangeText={setLastName} />
      <Button label="Save profile" onPress={() => save.mutate()} />
      <Button label="Settings" tone="ghost" onPress={() => router.push('/(app)/settings')} />
      <Button label="Plans" tone="ghost" onPress={() => router.push('/(app)/plans')} />
      <Button label="Log out" tone="ghost" onPress={async () => {
        try { await api('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: auth.refreshToken }) }); } catch { /* still clear local session */ }
        auth.logout();
        router.replace('/login');
      }} />
      {save.isError ? <ErrorNote message={(save.error as Error).message} /> : null}
    </Screen>
  );
}
