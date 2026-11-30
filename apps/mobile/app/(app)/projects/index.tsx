import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { api } from '../../../src/api';
import { Button, Card, Empty, ErrorNote, Field, Screen, Skeleton, Title } from '../../../src/ui';

export default function Projects() {
  const router = useRouter();
  const client = useQueryClient();
  const [name, setName] = useState('');
  const query = useQuery({ queryKey: ['projects'], queryFn: () => api<any>('/projects') });
  const create = useMutation({
    mutationFn: () => api('/projects', { method: 'POST', body: JSON.stringify({ name }) }),
    onSuccess: () => { setName(''); client.invalidateQueries({ queryKey: ['projects'] }); },
  });
  return (
    <Screen>
      <ScrollView>
        <Title subtitle="Group photos and staged results by listing.">Projects</Title>
        <Field label="New project" value={name} onChangeText={setName} placeholder="Maple Street" />
        <Button label="Create project" disabled={!name.trim() || create.isPending} onPress={() => create.mutate()} />
        {query.isLoading ? <Skeleton /> : null}
        {query.isError ? <ErrorNote message={(query.error as Error).message} onRetry={() => query.refetch()} /> : null}
        {query.data?.items.length === 0 ? <Empty title="No projects" body="Create one, then add an empty-room photo." /> : null}
        {query.data?.items.map((project: any) => (
          <Card key={project.id} onPress={() => router.push(`/projects/${project.id}`)}>
            <Text style={{ fontSize: 18 }}>{project.name}</Text>
            <Text style={{ color: '#6F675E' }}>{project._count.images} photos · {project._count.generations} generations</Text>
          </Card>
        ))}
      </ScrollView>
    </Screen>
  );
}
