import { useLocalSearchParams } from 'expo-router';
import { Image } from 'react-native';
import { apiBase } from '../../src/api';
import { useAuth } from '../../src/store';
import { Screen, Title } from '../../src/ui';

export default function Preview() {
  const { id, imageId } = useLocalSearchParams<{ id: string; imageId: string }>();
  const token = useAuth((state) => state.accessToken);
  return (
    <Screen>
      <Title subtitle="Full staged preview">Preview</Title>
      <Image
        source={{ uri: `${apiBase()}/generations/${id}/images/${imageId}/content`, headers: token ? { Authorization: `Bearer ${token}` } : undefined }}
        style={{ width: '100%', flex: 1, borderRadius: 18 }}
        resizeMode="contain"
      />
    </Screen>
  );
}
