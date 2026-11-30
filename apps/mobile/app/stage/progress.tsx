import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Text } from 'react-native';
import { api } from '../../src/api';
import { Button, ErrorNote, Screen, Title } from '../../src/ui';

const TERMINAL = ['COMPLETED', 'FAILED', 'CANCELLED'];

export default function Progress() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery({
    queryKey: ['generation', id],
    queryFn: () => api<any>(`/generations/${id}`),
    refetchInterval: (q) => (q.state.data && TERMINAL.includes(q.state.data.status) ? false : 2000),
  });
  useEffect(() => {
    if (query.data?.status === 'COMPLETED') router.replace({ pathname: '/stage/result', params: { id } });
  }, [query.data?.status, id, router]);
  const status = query.data?.status || 'QUEUED';
  return (
    <Screen>
      <Title subtitle="Uploading is done. The worker analyzes the room, generates the staging, then validates the image.">{status}</Title>
      <Text style={{ color: '#6F675E', marginBottom: 16 }}>{query.data?.errorMessage || 'This usually takes a little while. You can leave and check History.'}</Text>
      {query.isError ? <ErrorNote message={(query.error as Error).message} onRetry={() => query.refetch()} /> : null}
      {status === 'FAILED' || status === 'CANCELLED' ? <ErrorNote message={query.data?.errorMessage || status} /> : null}
      {status !== 'COMPLETED' && status !== 'FAILED' && status !== 'CANCELLED' ? (
        <Button label="Cancel job" tone="ghost" onPress={async () => { await api(`/generations/${id}/cancel`, { method: 'POST' }); query.refetch(); }} />
      ) : null}
      <Button label="Back to home" tone="ghost" onPress={() => router.replace('/(app)')} />
    </Screen>
  );
}
