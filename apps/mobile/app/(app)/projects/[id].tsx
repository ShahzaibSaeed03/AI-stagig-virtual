import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, Text } from 'react-native';
import { api, apiBase } from '../../../src/api';
import { useAuth, useDraft } from '../../../src/store';
import { Button, Card, ErrorNote, Screen, Skeleton, Title } from '../../../src/ui';

export default function ProjectDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const client = useQueryClient();
  const token = useAuth((state) => state.accessToken);
  const patch = useDraft((state) => state.patch);
  const query = useQuery({ queryKey: ['project', id], queryFn: () => api<any>(`/projects/${id}`) });
  const remove = useMutation({
    mutationFn: () => api(`/projects/${id}`, { method: 'DELETE' }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['projects'] }); router.back(); },
  });
  if (query.isLoading) return <Screen><Skeleton /></Screen>;
  if (query.isError || !query.data) return <Screen><ErrorNote message={(query.error as Error)?.message || 'Missing project'} onRetry={() => query.refetch()} /></Screen>;
  const project = query.data;
  return (
    <Screen>
      <ScrollView>
        <Title subtitle={project.description || 'Listing photos and staged results'}>{project.name}</Title>
        <Button label="Add a photo" onPress={() => { patch({ projectId: project.id, projectName: project.name }); router.push('/stage/upload'); }} />
        <Button label="Delete project" tone="ghost" onPress={() => remove.mutate()} />
        {project.images.length === 0 ? <Text style={{ color: '#6F675E', marginTop: 12 }}>No photos yet.</Text> : null}
        {project.images.map((image: any) => (
          <Card key={image.id}>
            <Text>{image.originalName}</Text>
            <Text style={{ color: '#6F675E' }}>{image.width}×{image.height}</Text>
          </Card>
        ))}
        {project.generations.map((job: any) => (
          <Card key={job.id} onPress={() => router.push({ pathname: '/stage/result', params: { id: job.id } })}>
            <Text>{job.status} · {job.style}</Text>
            <Text style={{ color: '#6F675E' }}>{job.generatedImages.length} result(s)</Text>
            {token && job.generatedImages[0] ? <Text style={{ color: '#6F675E' }}>{apiBase()}/generations/{job.id}/images/{job.generatedImages[0].id}/content</Text> : null}
          </Card>
        ))}
      </ScrollView>
    </Screen>
  );
}
