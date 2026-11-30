import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text } from 'react-native';
import { z } from 'zod';
import { api } from '../../src/api';
import { QUALITIES, Quality } from '../../src/constants';
import { useDraft } from '../../src/store';
import { Button, Choice, ErrorNote, Field, Screen, Title } from '../../src/ui';

const schema = z.object({
  instructions: z.string().max(2000).optional(),
  variations: z.coerce.number().int().min(1).max(4),
});

export default function Instructions() {
  const router = useRouter();
  const draft = useDraft();
  const [error, setError] = useState('');
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { instructions: draft.instructions, variations: draft.variations } });

  return (
    <Screen>
      <Title subtitle="Quality and variation count are enforced by your plan on the server.">Final details</Title>
      {QUALITIES.map(([value, label, detail]) => (
        <Choice key={value} label={label} detail={detail} selected={draft.quality === value} onPress={() => draft.patch({ quality: value as Quality })} />
      ))}
      <Controller control={form.control} name="instructions" render={({ field, fieldState }) => (
        <Field label="Custom instructions" multiline value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} />
      )} />
      <Controller control={form.control} name="variations" render={({ field, fieldState }) => (
        <Field label="Variations" keyboardType="number-pad" value={String(field.value)} onChangeText={field.onChange} error={fieldState.error?.message} />
      )} />
      {error ? <ErrorNote message={error} /> : null}
      <Button label={form.formState.isSubmitting ? 'Queuing…' : 'Start staging'} disabled={form.formState.isSubmitting} onPress={form.handleSubmit(async (values) => {
        if (!draft.projectId || !draft.uploadId || !draft.roomType || !draft.style) {
          setError('Choose a photo, room type, and style first.');
          return;
        }
        setError('');
        try {
          const job = await api<{ id: string }>('/generations', {
            method: 'POST',
            body: JSON.stringify({
              projectId: draft.projectId,
              uploadedImageId: draft.uploadId,
              roomType: draft.roomType,
              style: draft.style,
              quality: draft.quality,
              customInstructions: values.instructions,
              variationsCount: Number(values.variations),
              idempotencyKey: `mobile-${draft.uploadId}-${Date.now()}`,
            }),
          });
          draft.patch({ instructions: values.instructions || '', variations: Number(values.variations), jobId: job.id });
          router.replace({ pathname: '/stage/progress', params: { id: job.id } });
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not start staging');
        }
      })} />
      <Text style={{ color: '#6F675E', marginTop: 8 }}>The request returns immediately. Gemini runs on the worker.</Text>
    </Screen>
  );
}
