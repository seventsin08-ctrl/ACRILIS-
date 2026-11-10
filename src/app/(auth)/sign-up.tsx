import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Button, Card, Txt } from '@/components/ui';
import { signUpSchema } from '@/features/authSchemas';
import { haptic } from '@/lib/haptics';
import { setPendingVerificationEmail, useAuth } from '@/stores/auth';
import { space } from '@/theme/tokens';

type F = z.infer<typeof signUpSchema>;

export default function SignUp() {
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState: { errors, isSubmitting } } = useForm<F>({ resolver: zodResolver(signUpSchema), defaultValues: { name: '', email: '', password: '', confirm: '' } });
  const submit = handleSubmit(async (v) => {
    setError(null);
    try {
      const { needsVerification } = await useAuth.getState().signUp(v.name, v.email, v.password);
      haptic('success');
      if (needsVerification) {
        setPendingVerificationEmail(v.email);
        router.replace({ pathname: '/(auth)/verify-email', params: { email: v.email } });
      }
    } catch (e) { haptic('error'); setError((e as Error).message); }
  });
  const f = (name: keyof F, label: string, extra: object = {}) => (
    <Controller control={control} name={name} render={({ field }) => (
      <TextField label={label} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors[name]?.message} {...extra} />
    )} />
  );
  return (
    <Screen back title="Create account" subtitle="Your data is private to you and protected by row-level security." keyboard>
      {error && <Card style={{ marginBottom: space.lg }}><Txt tone="danger" accessibilityLiveRegion="assertive">{error}</Txt></Card>}
      {f('name', 'Name', { autoComplete: 'name', textContentType: 'name' })}
      {f('email', 'Email', { autoCapitalize: 'none', keyboardType: 'email-address', autoComplete: 'email', textContentType: 'emailAddress' })}
      {f('password', 'Password', { secureTextEntry: true, autoComplete: 'new-password', textContentType: 'newPassword', hint: 'At least 8 characters with a letter and a number' })}
      {f('confirm', 'Confirm password', { secureTextEntry: true, autoComplete: 'new-password', textContentType: 'newPassword' })}
      <Button title="Create account" onPress={submit} loading={isSubmitting} style={{ marginTop: space.sm }} />
      <Button title="I already have an account" variant="plain" onPress={() => router.replace('/(auth)/sign-in')} style={{ marginTop: space.md }} />
    </Screen>
  );
}
