import { zodResolver } from '@hookform/resolvers/zod';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Button, Card, EmptyState, Txt } from '@/components/ui';
import { forgotSchema } from '@/features/authSchemas';
import { useAuth } from '@/stores/auth';
import { space } from '@/theme/tokens';

type F = z.infer<typeof forgotSchema>;

export default function ForgotPassword() {
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState: { errors, isSubmitting } } = useForm<F>({ resolver: zodResolver(forgotSchema), defaultValues: { email: '' } });
  const submit = handleSubmit(async (v) => {
    setError(null);
    try { await useAuth.getState().sendPasswordReset(v.email); setSent(v.email); } catch (e) { setError((e as Error).message); }
  });
  if (sent) {
    return (
      <Screen back>
        <EmptyState icon="mail-unread-outline" title="Check your email" message={`If an account exists for ${sent}, we sent a link to reset your password. Open it on this phone to choose a new password.`} />
      </Screen>
    );
  }
  return (
    <Screen back title="Reset password" subtitle="We'll email you a secure link." keyboard>
      {error && <Card style={{ marginBottom: space.lg }}><Txt tone="danger">{error}</Txt></Card>}
      <Controller control={control} name="email" render={({ field }) => (
        <TextField label="Email" value={field.value} onChangeText={field.onChange} error={errors.email?.message} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      )} />
      <Button title="Send reset link" onPress={submit} loading={isSubmitting} />
    </Screen>
  );
}
