import { Stack } from 'expo-router';

export default function StageLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F6F3EE' } }} />;
}
