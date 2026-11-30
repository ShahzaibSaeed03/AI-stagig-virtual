import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ScrollView, Text } from 'react-native';
import { api } from '../../src/api';
import { Button, Card, ErrorNote, Screen, Title } from '../../src/ui';

export default function Plans() {
  const client = useQueryClient();
  const plans = useQuery({ queryKey: ['plans'], queryFn: () => api<any[]>('/plans') });
  const current = useQuery({ queryKey: ['subscription'], queryFn: () => api<any>('/subscriptions/me') });
  const change = useMutation({
    mutationFn: (planCode: string) => api<any>('/subscriptions/change', { method: 'POST', body: JSON.stringify({ planCode }) }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['subscription'] }); client.invalidateQueries({ queryKey: ['wallet'] }); },
  });
  return (
    <Screen>
      <ScrollView>
        <Title subtitle="Switching a paid plan records a pending payment. Stripe is not connected, so no card is charged.">Plans</Title>
        {current.data ? <Text style={{ marginBottom: 12 }}>Current: {current.data.plan.name}</Text> : null}
        {change.isError ? <ErrorNote message={(change.error as Error).message} /> : null}
        {change.data?.billing === 'not_collected' ? <Text style={{ color: '#6F675E', marginBottom: 8 }}>Plan updated. Payment is pending and was not collected.</Text> : null}
        {plans.data?.map((plan) => (
          <Card key={plan.id}>
            <Text style={{ fontSize: 20 }}>{plan.name}</Text>
            <Text style={{ color: '#6F675E' }}>{plan.description}</Text>
            <Text>{plan.monthlyCredits} credits · {plan.maxImageSizeMb} MB · {(plan.priceCents / 100).toFixed(0)} USD / mo</Text>
            <Button label={current.data?.plan.code === plan.code ? 'Current plan' : 'Switch to this plan'} disabled={current.data?.plan.code === plan.code || change.isPending} onPress={() => change.mutate(plan.code)} />
          </Card>
        ))}
      </ScrollView>
    </Screen>
  );
}
