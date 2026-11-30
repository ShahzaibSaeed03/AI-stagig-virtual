import { useRouter } from 'expo-router';
import { ScrollView } from 'react-native';
import { ROOM_TYPES, RoomType } from '../../src/constants';
import { useDraft } from '../../src/store';
import { Button, Choice, Screen, Title } from '../../src/ui';

export default function RoomTypeScreen() {
  const router = useRouter();
  const draft = useDraft();
  return (
    <Screen>
      <ScrollView>
        <Title subtitle="The prompt keeps this room type. It will not invent a different room.">What room is this?</Title>
        {ROOM_TYPES.map(([value, label]) => (
          <Choice key={value} label={label} selected={draft.roomType === value} onPress={() => draft.patch({ roomType: value as RoomType })} />
        ))}
        <Button label="Continue" disabled={!draft.roomType} onPress={() => router.push('/stage/style')} />
      </ScrollView>
    </Screen>
  );
}
