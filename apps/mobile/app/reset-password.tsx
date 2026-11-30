import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { api } from '../src/api';
import { Button, ErrorNote, Field, Screen, Title } from '../src/ui';

const schema = z.object({
  token: z.string().min(20, 'Paste the token from the reset email'),
  password: z.string().min(8).regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, 'Include a letter and a number'),
});

export default function ResetPassword() {
  const router = useRouter();
  const [error, setError] = useState('');
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { token: '', password: '' } });
  return (
    <Screen>
      <Title subtitle="Paste the token from the server log or email, then choose a new password.">Choose a new password</Title>
      {error ? <ErrorNote message={error} /> : null}
      <Controller control={form.control} name="token" render={({ field, fieldState }) => (
        <Field label="Reset token" autoCapitalize="none" value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} />
      )} />
      <Controller control={form.control} name="password" render={({ field, fieldState }) => (
        <Field label="New password" secureTextEntry value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} />
      )} />
      <Button label="Update password" onPress={form.handleSubmit(async (values) => {
        setError('');
        try {
          await api('/auth/reset-password', { method: 'POST', body: JSON.stringify(values) });
          router.replace('/login');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Reset failed');
        }
      })} />
    </Screen>
  );
}
