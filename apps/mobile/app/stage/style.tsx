import { useRouter } from 'expo-router';
import { ScrollView } from 'react-native';
import { STYLES, Style } from '../../src/constants';
import { useDraft } from '../../src/store';
import { Button, Choice, Screen, Title } from '../../src/ui';

export default function StyleScreen() {
  const router = useRouter();
  const draft = useDraft();
  return (
    <Screen>
      <ScrollView>
        <Title subtitle="Furniture and decor follow this style. Walls, windows, doors, ceiling, and floor stay put.">Choose a style</Title>
        {STYLES.map(([value, label]) => (
          <Choice key={value} label={label} selected={draft.style === value} onPress={() => draft.patch({ style: value as Style })} />
        ))}
        <Button label="Continue" disabled={!draft.style} onPress={() => router.push('/stage/instructions')} />
      </ScrollView>
    </Screen>
  );
}
