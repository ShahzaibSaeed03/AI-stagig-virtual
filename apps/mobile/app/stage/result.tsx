import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system/legacy';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { api, apiBase } from '../../src/api';
import { useAuth, useDraft } from '../../src/store';
import { Button, ErrorNote, Screen, Skeleton, Title } from '../../src/ui';

export default function Result() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const token = useAuth((state) => state.accessToken);
  const draft = useDraft();
  const client = useQueryClient();
  const [showAfter, setShowAfter] = useState(true);
  const query = useQuery({ queryKey: ['generation', id], queryFn: () => api<any>(`/generations/${id}`) });
  const regen = useMutation({
    mutationFn: () => api<any>(`/generations/${id}/regenerate`, { method: 'POST', body: JSON.stringify({ idempotencyKey: `regen-${id}-${Date.now()}` }) }),
    onSuccess: (job) => router.replace({ pathname: '/stage/progress', params: { id: job.id } }),
  });
  const remove = useMutation({
    mutationFn: () => api(`/generations/${id}`, { method: 'DELETE' }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['history'] }); router.replace('/(app)/history'); },
  });

  if (query.isLoading) return <Screen><Skeleton height={280} /></Screen>;
  if (query.isError || !query.data) return <Screen><ErrorNote message={(query.error as Error)?.message || 'Missing generation'} onRetry={() => query.refetch()} /></Screen>;
  const job = query.data;
  const after = job.generatedImages[0];
  const beforeUri = draft.localUri && draft.uploadId === job.uploadedImageId ? draft.localUri : `${apiBase()}/uploads/${job.uploadedImageId}/content`;
  const afterUri = after ? `${apiBase()}/generations/${job.id}/images/${after.id}/content` : '';
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

  async function download() {
    if (!after) return;
    const dest = `${FileSystem.cacheDirectory}staged-${after.id}.jpg`;
    const file = await FileSystem.downloadAsync(`${apiBase()}/generations/${job.id}/images/${after.id}/content?download=1`, dest, { headers });
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri);
  }

  return (
    <Screen>
      <Title subtitle={`${job.roomType} · ${job.style} · ${job.status}`}>Before and after</Title>
      <View style={{ borderRadius: 18, overflow: 'hidden', marginBottom: 12, backgroundColor: '#fff' }}>
        <Image source={{ uri: showAfter && afterUri ? afterUri : beforeUri, headers }} style={{ width: '100%', height: 280 }} />
      </View>
      <Button label={showAfter ? 'Show original' : 'Show staged'} tone="ghost" onPress={() => setShowAfter((value) => !value)} />
      {after ? <Button label="Open preview" onPress={() => router.push({ pathname: '/stage/preview', params: { id: job.id, imageId: after.id } })} /> : null}
      {after ? <Button label="Download" onPress={download} /> : null}
      <Button label="Regenerate" tone="ghost" onPress={() => regen.mutate()} />
      <Button label="Delete" tone="ghost" onPress={() => remove.mutate()} />
      {job.errorMessage ? <Text style={{ color: '#9F2D2D', marginTop: 8 }}>{job.errorMessage}</Text> : null}
      {regen.isError ? <ErrorNote message={(regen.error as Error).message} /> : null}
    </Screen>
  );
}
