import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image } from 'react-native';
import { api } from '../../src/api';
import { useDraft } from '../../src/store';
import { Button, ErrorNote, Field, Screen, Title } from '../../src/ui';

export default function UploadScreen() {
  const router = useRouter();
  const draft = useDraft();
  const [name, setName] = useState(draft.projectName || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function pick() {
    setError('');
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Photo library permission is required to choose a room photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setBusy(true);
    try {
      let projectId = draft.projectId;
      if (!projectId) {
        const project = await api<{ id: string; name: string }>('/projects', {
          method: 'POST',
          body: JSON.stringify({ name: name.trim() || `Staging ${new Date().toLocaleDateString()}` }),
        });
        projectId = project.id;
        draft.patch({ projectId, projectName: project.name });
      }
      const body = new FormData();
      body.append('projectId', projectId);
      body.append('file', { uri: asset.uri, name: asset.fileName || 'room.jpg', type: asset.mimeType || 'image/jpeg' } as unknown as Blob);
      const image = await api<{ id: string }>('/uploads', { method: 'POST', body });
      draft.patch({ uploadId: image.id, localUri: asset.uri, projectId });
      router.push('/stage/room-type');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title subtitle="JPEG, PNG, or WebP. The server checks type, dimensions, and your plan’s size limit.">Choose an empty room</Title>
      {!draft.projectId ? <Field label="Project name" value={name} onChangeText={setName} placeholder="Maple Street" /> : null}
      {draft.localUri ? <Image source={{ uri: draft.localUri }} style={{ width: '100%', height: 220, borderRadius: 16, marginBottom: 12 }} /> : null}
      {error ? <ErrorNote message={error} /> : null}
      <Button label={busy ? 'Uploading…' : 'Pick photo and upload'} disabled={busy} onPress={pick} />
    </Screen>
  );
}
