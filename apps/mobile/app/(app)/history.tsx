import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ScrollView, Text } from 'react-native';
import { api } from '../../src/api';
import { Button, Card, Empty, ErrorNote, Screen, Skeleton, Title } from '../../src/ui';

export default function History() {
  const router = useRouter();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['history'], queryFn: () => api<any>('/generations') });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/generations/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['history'] }),
  });
  return (
    <Screen>
      <ScrollView>
        <Title subtitle="Every staging job, including failures and cancellations.">History</Title>
        {query.isLoading ? <Skeleton /> : null}
        {query.isError ? <ErrorNote message={(query.error as Error).message} onRetry={() => query.refetch()} /> : null}
        {query.data?.items.length === 0 ? <Empty title="Nothing staged yet" body="A completed or failed job will show up here." /> : null}
        {query.data?.items.map((job: any) => (
          <Card key={job.id}>
            <Text onPress={() => router.push({ pathname: '/stage/result', params: { id: job.id } })}>{job.project.name} · {job.status}</Text>
            <Text style={{ color: '#6F675E' }}>{job.roomType} · {job.style} · {job.creditCost} credits</Text>
            <Button label="Delete" tone="ghost" onPress={() => remove.mutate(job.id)} />
          </Card>
        ))}
      </ScrollView>
    </Screen>
  );
}
