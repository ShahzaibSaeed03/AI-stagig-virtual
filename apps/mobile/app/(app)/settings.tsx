import { useState } from 'react';
import { Text } from 'react-native';
import { z } from 'zod';
import { api } from '../../src/api';
import { useAuth } from '../../src/store';
import { Button, ErrorNote, Field, Screen, Title } from '../../src/ui';

const passwordSchema = z.object({
  currentPassword: z.string().min(8),
  newPassword: z.string().min(8).regex(/^(?=.*[A-Za-z])(?=.*\d).+$/),
});

export default function Settings() {
  const auth = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  return (
    <Screen>
      <Title subtitle="Verification links and password resets are sent by the server mailer.">Settings</Title>
      <Text style={{ color: '#6F675E', marginBottom: 12 }}>API: {process.env.EXPO_PUBLIC_API_URL || 'EXPO_PUBLIC_API_URL is not set'}</Text>
      <Text style={{ marginBottom: 12 }}>Email {auth.user?.emailVerified ? 'verified' : 'not verified yet'}</Text>
      {!auth.user?.emailVerified ? (
        <Button label="Resend verification" onPress={async () => {
          setError('');
          try {
            await api('/auth/resend-verification', { method: 'POST' });
            setMessage('Verification link logged by the API.');
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not resend');
          }
        }} />
      ) : null}
      <Field label="Current password" secureTextEntry value={currentPassword} onChangeText={setCurrentPassword} />
      <Field label="New password" secureTextEntry value={newPassword} onChangeText={setNewPassword} />
      <Button label="Change password" onPress={async () => {
        const parsed = passwordSchema.safeParse({ currentPassword, newPassword });
        if (!parsed.success) { setError(parsed.error.issues[0]?.message || 'Check the passwords'); return; }
        setError('');
        try {
          await api('/users/me/password', { method: 'PATCH', body: JSON.stringify(parsed.data) });
          setMessage('Password updated. Sign in again.');
          auth.logout();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not change password');
        }
      }} />
      {message ? <Text style={{ marginTop: 12 }}>{message}</Text> : null}
      {error ? <ErrorNote message={error} /> : null}
      <Button label="Delete account" tone="ghost" onPress={async () => {
        await api('/users/me', { method: 'DELETE' });
        auth.logout();
      }} />
    </Screen>
  );
}
