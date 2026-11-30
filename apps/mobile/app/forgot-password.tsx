import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { api } from '../src/api';
import { Button, ErrorNote, Field, Screen, Title } from '../src/ui';

const schema = z.object({ email: z.string().email() });

export default function ForgotPassword() {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { email: '' } });
  return (
    <Screen>
      <Title subtitle="If the account exists, the API logs a reset token in development.">Reset password</Title>
      {error ? <ErrorNote message={error} /> : null}
      {message ? <ErrorNote message={message} /> : null}
      <Controller control={form.control} name="email" render={({ field, fieldState }) => (
        <Field label="Email" autoCapitalize="none" keyboardType="email-address" value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} />
      )} />
      <Button label="Send reset token" onPress={form.handleSubmit(async (values) => {
        setError('');
        try {
          const data = await api<{ message: string }>('/auth/forgot-password', { method: 'POST', body: JSON.stringify(values) });
          setMessage(data.message);
          router.push('/reset-password');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not send reset');
        }
      })} />
      <Link href="/login" style={{ marginTop: 16, color: '#1F4D3A' }}>Back to sign in</Link>
    </Screen>
  );
}
