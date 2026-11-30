import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { api } from '../src/api';
import { Account, useAuth } from '../src/store';
import { Button, ErrorNote, Field, Screen, Title } from '../src/ui';

const schema = z.object({
  firstName: z.string().min(1, 'Enter your first name'),
  lastName: z.string().min(1, 'Enter your last name'),
  email: z.string().email('Enter a valid email'),
  password: z.string().min(8, 'Use at least 8 characters').regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, 'Include a letter and a number'),
});

export default function Register() {
  const router = useRouter();
  const setSession = useAuth((state) => state.setSession);
  const [error, setError] = useState('');
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { firstName: '', lastName: '', email: '', password: '' } });
  return (
    <Screen>
      <Title subtitle="The Free plan includes monthly credits. Verify the email the server logs in development.">Create your studio</Title>
      {error ? <ErrorNote message={error} /> : null}
      {(['firstName', 'lastName', 'email', 'password'] as const).map((name) => (
        <Controller key={name} control={form.control} name={name} render={({ field, fieldState }) => (
          <Field
            label={name === 'firstName' ? 'First name' : name === 'lastName' ? 'Last name' : name === 'email' ? 'Email' : 'Password'}
            autoCapitalize={name === 'email' || name === 'password' ? 'none' : 'words'}
            secureTextEntry={name === 'password'}
            value={field.value}
            onChangeText={field.onChange}
            error={fieldState.error?.message}
          />
        )} />
      ))}
      <Button label={form.formState.isSubmitting ? 'Creating…' : 'Create account'} disabled={form.formState.isSubmitting} onPress={form.handleSubmit(async (values) => {
        setError('');
        try {
          const data = await api<{ user: Account; tokens: { accessToken: string; refreshToken: string } }>('/auth/register', { method: 'POST', body: JSON.stringify(values) });
          setSession({ ...data.tokens, user: data.user });
          router.replace('/(app)');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not register');
        }
      })} />
      <Link href="/login" style={{ marginTop: 16, color: '#1F4D3A' }}>I already have an account</Link>
    </Screen>
  );
}
