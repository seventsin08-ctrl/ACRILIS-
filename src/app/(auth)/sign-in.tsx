import { zodResolver } from '@hookform/resolvers/zod';
import { Link, router } from 'expo-router';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';
import type { z } from 'zod';
import { TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Button, Card, Txt } from '@/components/ui';
import { signInSchema } from '@/features/authSchemas';
import { haptic } from '@/lib/haptics';
import { useAuth } from '@/stores/auth';
import { space } from '@/theme/tokens';

type F = z.infer<typeof signInSchema>;

export default function SignIn() {
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState: { errors, isSubmitting } } = useForm<F>({ resolver: zodResolver(signInSchema), defaultValues: { email: '', password: '' } });
  const submit = handleSubmit(async (v) => {
    setError(null);
    try { await useAuth.getState().signIn(v.email, v.password); haptic('success'); }
    catch (e) { haptic('error'); setError((e as Error).message); }
  });
  return (
    <Screen back title="Welcome back" subtitle="Sign in to sync and back up your data." keyboard>
      {error && <Card style={{ marginBottom: space.lg }}><Txt tone="danger" accessibilityLiveRegion="assertive">{error}</Txt></Card>}
      <Controller control={control} name="email" render={({ field }) => (
        <TextField label="Email" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.email?.message}
          autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" returnKeyType="next" />
      )} />
      <Controller control={control} name="password" render={({ field }) => (
        <TextField label="Password" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.password?.message}
          secureTextEntry autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => submit()} />
      )} />
      <Button title="Sign in" onPress={submit} loading={isSubmitting} style={{ marginTop: space.sm }} />
      <View style={{ alignItems: 'center', marginTop: space.xl, gap: space.lg }}>
        <Link href="/(auth)/forgot-password"><Txt tone="accent">Forgot password?</Txt></Link>
        <Button title="Create an account" variant="plain" onPress={() => router.replace('/(auth)/sign-up')} />
      </View>
    </Screen>
  );
}
