import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text } from 'react-native';
import { z } from 'zod';
import { api } from '../src/api';
import { Account, useAuth } from '../src/store';
import { Button, ErrorNote, Field, Screen, Title } from '../src/ui';

const schema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(8, 'Use at least 8 characters'),
});

export default function Login() {
  const router = useRouter();
  const setSession = useAuth((state) => state.setSession);
  const [error, setError] = useState('');
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  return (
    <Screen>
      <Title subtitle="Sign in to stage the next listing.">Welcome back</Title>
      {error ? <ErrorNote message={error} /> : null}
      <Controller control={form.control} name="email" render={({ field, fieldState }) => (
        <Field label="Email" autoCapitalize="none" keyboardType="email-address" value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} />
      )} />
      <Controller control={form.control} name="password" render={({ field, fieldState }) => (
        <Field label="Password" secureTextEntry value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} />
      )} />
      <Button label={form.formState.isSubmitting ? 'Signing in…' : 'Sign in'} disabled={form.formState.isSubmitting} onPress={form.handleSubmit(async (values) => {
        setError('');
        try {
          const data = await api<{ user: Account; tokens: { accessToken: string; refreshToken: string } }>('/auth/login', {
            method: 'POST',
            body: JSON.stringify(values),
          });
          setSession({ ...data.tokens, user: data.user });
          router.replace('/(app)');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not sign in');
        }
      })} />
      <Link href="/forgot-password" style={{ marginTop: 16, color: '#1F4D3A' }}>Forgot password</Link>
      <Text style={{ marginTop: 18, color: '#6F675E' }}>New here? <Link href="/register" style={{ color: '#1F4D3A' }}>Create an account</Link></Text>
    </Screen>
  );
}
