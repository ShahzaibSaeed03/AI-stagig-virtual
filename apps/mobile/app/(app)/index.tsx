import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { api } from '../../src/api';
import { useDraft } from '../../src/store';
import { Button, Card, ErrorNote, Screen, Skeleton, Title } from '../../src/ui';

export default function Dashboard() {
  const router = useRouter();
  const reset = useDraft((state) => state.reset);
  const query = useQuery({ queryKey: ['dashboard'], queryFn: () => api<any>('/dashboard') });
  return (
    <Screen>
      <ScrollView>
        <Title subtitle="Stage an empty room without moving the architecture.">Today</Title>
        <Button label="Quick stage" onPress={() => { reset(); router.push('/stage/upload'); }} />
        {query.isLoading ? <Skeleton /> : null}
        {query.isError ? <ErrorNote message={(query.error as Error).message} onRetry={() => query.refetch()} /> : null}
        {query.data ? (
          <>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <Card style={{ flex: 1 }}><Text>Credits</Text><Text style={{ fontSize: 28 }}>{query.data.credits.balance}</Text></Card>
              <Card style={{ flex: 1 }}><Text>This month</Text><Text style={{ fontSize: 28 }}>{query.data.credits.usedThisMonth}</Text></Card>
            </View>
            <Card>
              <Text>{query.data.totals.projects} projects · {query.data.totals.completed} staged · {query.data.stats.successRate}% success</Text>
              <Text style={{ color: '#6F675E', marginTop: 6 }}>{query.data.plan?.name || 'Free'} plan · {query.data.credits.reserved} credits held</Text>
            </Card>
            <Text style={{ fontSize: 18, marginBottom: 8 }}>Recent generations</Text>
            {query.data.recentGenerations.length === 0 ? <Text style={{ color: '#6F675E' }}>No generations yet. Start with a quick stage.</Text> : null}
            {query.data.recentGenerations.map((job: any) => (
              <Card key={job.id} onPress={() => router.push({ pathname: '/stage/result', params: { id: job.id } })}>
                <Text>{job.project.name}</Text>
                <Text style={{ color: '#6F675E' }}>{job.status} · {job.roomType}</Text>
              </Card>
            ))}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
