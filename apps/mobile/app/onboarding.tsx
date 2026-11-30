import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Screen, Title, Button, Card } from '../src/ui';

const slides = [
  ['Photograph the empty room', 'Use a straight-on photo. We keep the walls, windows, doors, and camera exactly where they are.'],
  ['Choose the room and the style', 'Living rooms through empty properties, from modern luxury to coastal.'],
  ['Review the staged result', 'Compare before and after, download the image, and keep every generation with the listing.'],
];

export default function Onboarding() {
  const [index, setIndex] = useState(0);
  const router = useRouter();
  const slide = slides[index];
  return (
    <Screen>
      <Title subtitle={`Step ${index + 1} of ${slides.length}`}>Welcome</Title>
      <Card>
        <Title subtitle={slide[1]}>{slide[0]}</Title>
      </Card>
      <Button
        label={index === slides.length - 1 ? 'Create an account' : 'Continue'}
        onPress={async () => {
          if (index < slides.length - 1) {
            setIndex(index + 1);
            return;
          }
          await AsyncStorage.setItem('vs-onboarded', '1');
          router.replace('/register');
        }}
      />
      <Button label="I already have an account" tone="ghost" onPress={async () => {
        await AsyncStorage.setItem('vs-onboarded', '1');
        router.replace('/login');
      }} />
    </Screen>
  );
}
