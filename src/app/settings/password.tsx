import { goBack } from '@/lib/nav';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert } from 'react-native';
import type { z } from 'zod';
import { TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Button, Card, Txt } from '@/components/ui';
import { newPasswordSchema } from '@/features/authSchemas';
import { haptic } from '@/lib/haptics';
import { useAuth } from '@/stores/auth';
import { space } from '@/theme/tokens';

type F = z.infer<typeof newPasswordSchema>;

/** Change password (requires current password) or set a new one after a reset link (recovery=1). */
export default function Password() {
  const { recovery } = useLocalSearchParams<{ recovery?: string }>();
  const isRecovery = recovery === '1' || useAuth.getState().passwordRecovery;
  const [current, setCurrent] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState: { errors, isSubmitting } } = useForm<F>({ resolver: zodResolver(newPasswordSchema), defaultValues: { password: '', confirm: '' } });
  const submit = handleSubmit(async (v) => {
    setError(null);
    try {
      if (!isRecovery && !(await useAuth.getState().verifyPassword(current))) throw new Error('Current password is incorrect.');
      await useAuth.getState().updatePassword(v.password);
      haptic('success');
      Alert.alert('Password updated');
      goBack();
    } catch (e) { haptic('error'); setError((e as Error).message); }
  });
  return (
    <Screen back title={isRecovery ? 'Choose a new password' : 'Change password'} keyboard>
      {error && <Card style={{ marginBottom: space.lg }}><Txt tone="danger">{error}</Txt></Card>}
      {!isRecovery && <TextField label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" />}
      <Controller control={control} name="password" render={({ field }) => <TextField label="New password" value={field.value} onChangeText={field.onChange} error={errors.password?.message} secureTextEntry autoComplete="new-password" hint="At least 8 characters with a letter and a number" />} />
      <Controller control={control} name="confirm" render={({ field }) => <TextField label="Confirm new password" value={field.value} onChangeText={field.onChange} error={errors.confirm?.message} secureTextEntry autoComplete="new-password" />} />
      <Button title="Update password" onPress={submit} loading={isSubmitting} />
    </Screen>
  );
}
