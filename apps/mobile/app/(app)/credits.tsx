import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ScrollView, Text } from 'react-native';
import { api } from '../../src/api';
import { Button, Card, Empty, ErrorNote, Screen, Skeleton, Title } from '../../src/ui';

export default function Credits() {
  const router = useRouter();
  const wallet = useQuery({ queryKey: ['wallet'], queryFn: () => api<any>('/credits/wallet') });
  const history = useQuery({ queryKey: ['credit-history'], queryFn: () => api<any>('/credits/transactions') });
  return (
    <Screen>
      <ScrollView>
        <Title subtitle="Credits are reserved before Gemini runs, captured on success, and released on failure.">Wallet</Title>
        {wallet.isLoading ? <Skeleton height={120} /> : null}
        {wallet.isError ? <ErrorNote message={(wallet.error as Error).message} onRetry={() => wallet.refetch()} /> : null}
        {wallet.data ? (
          <Card>
            <Text style={{ fontSize: 36 }}>{wallet.data.balance}</Text>
            <Text style={{ color: '#6F675E' }}>{wallet.data.reserved} reserved for jobs in progress</Text>
          </Card>
        ) : null}
        <Button label="View plans" onPress={() => router.push('/(app)/plans')} />
        {history.data?.items.length === 0 ? <Empty title="No transactions" body="Signup grants the Free plan credits." /> : null}
        {history.data?.items.map((item: any) => (
          <Card key={item.id}>
            <Text>{item.type} · {item.amount}</Text>
            <Text style={{ color: '#6F675E' }}>{item.reason || 'Credit movement'} · balance {item.balanceAfter}</Text>
          </Card>
        ))}
      </ScrollView>
    </Screen>
  );
}
