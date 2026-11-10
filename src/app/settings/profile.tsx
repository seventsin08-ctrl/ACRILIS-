import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert } from 'react-native';
import { ImageField, TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Button, Card, Section, Txt } from '@/components/ui';
import { emailSchema } from '@/features/authSchemas';
import { haptic } from '@/lib/haptics';
import { resetBootstrap } from '@/services/bootstrap';
import { wipeLocalUserData } from '@/services/dataTransfer';
import { supabase } from '@/services/supabase';
import { removeLocalProfile, useAuth } from '@/stores/auth';
import { confirmSensitive } from '@/stores/lock';
import { space } from '@/theme/tokens';

export default function Profile() {
  const user = useAuth((s) => s.user)!;
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email ?? '');
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const [pw, setPw] = useState('');
  const [delBusy, setDelBusy] = useState(false);

  const save = async () => {
    if (!name.trim()) return Alert.alert('Name is required');
    if (user.mode === 'cloud' && !emailSchema.safeParse(email).success) return Alert.alert('Enter a valid email');
    setBusy(true);
    try {
      const r = await useAuth.getState().updateProfile({ name: name.trim(), email: user.mode === 'cloud' ? email : undefined });
      haptic('success');
      if (r.emailChangePending) Alert.alert('Confirm your new email', 'We sent confirmation links. Your email changes after you confirm.');
      else router.back();
    } catch (e) { Alert.alert("Couldn't update profile", (e as Error).message); } finally { setBusy(false); }
  };

  const deleteAccount = async () => {
    setDelBusy(true);
    try {
      if (user.mode === 'cloud') {
        if (!(await useAuth.getState().verifyPassword(pw))) throw new Error('Incorrect password.');
        const { error } = await supabase!.functions.invoke('delete-account', { method: 'POST' });
        if (error) throw new Error(`The server could not delete the account: ${error.message}. Make sure the delete-account function is deployed (see README).`);
      } else if (!(await confirmSensitive('Delete this device profile and all its data?'))) {
        setDelBusy(false);
        return;
      }
      await wipeLocalUserData();
      if (user.mode === 'local') await removeLocalProfile();
      resetBootstrap();
      await useAuth.getState().signOut();
    } catch (e) { Alert.alert('Account not deleted', (e as Error).message); setDelBusy(false); }
  };

  return (
    <Screen back title="Profile" keyboard>
      <ImageField label="Profile photo" value={user.avatarUri} onChange={(v) => useAuth.getState().updateProfile({ avatarUri: v })} />
      <TextField label="Name" value={name} onChangeText={setName} autoComplete="name" />
      {user.mode === 'cloud' ? (
        <TextField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" hint={user.emailVerified ? 'Verified' : 'Not verified yet — check your inbox'} />
      ) : <Txt variant="footnote" tone="secondary" style={{ marginBottom: space.lg }}>Device-only profile. Create a cloud account to sync and back up automatically (sign out, then choose Create account).</Txt>}
      <Button title="Save" onPress={save} loading={busy} />
      <Section title="Danger zone" style={{ marginTop: space.xxxl }}>
        <Card style={{ gap: space.md }}>
          <Txt tone="secondary">Permanently delete your {user.mode === 'cloud' ? 'account, cloud data' : 'profile'} and all data on this device. Export a backup first if you want to keep anything.</Txt>
          <Button title="Delete account" variant="destructive" icon="trash-outline" onPress={() => { setPw(''); setDel(true); }} />
        </Card>
      </Section>
      <Sheet visible={del} onClose={() => setDel(false)} title="Delete account">
        <Txt style={{ marginBottom: space.lg }}>This cannot be undone. All vehicles, bills, finances, documents and settings for this account will be erased.</Txt>
        {user.mode === 'cloud' && <TextField label="Current password" value={pw} onChangeText={setPw} secureTextEntry autoComplete="current-password" />}
        <Button title="Delete permanently" variant="destructive" loading={delBusy} disabled={user.mode === 'cloud' && !pw} onPress={deleteAccount} />
      </Sheet>
    </Screen>
  );
}
