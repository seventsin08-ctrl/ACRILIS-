import { goBack } from '@/lib/nav';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, useWatch, type Resolver } from 'react-hook-form';
import { Alert, View } from 'react-native';
import { DateField, ImageField, MoneyField, NumberField, type Option, SelectField, SwitchRow, TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Button, Card, EmptyState, SkeletonList, Txt } from '@/components/ui';
import { logActivity } from '@/db/activity';
import { cleanupAttachments, ENTITIES } from '@/features/entities';
import { buildSchema, type FieldDef, formToRecord, type FormValues, recordToForm } from '@/features/formKit';
import { haptic } from '@/lib/haptics';
import { getSettings } from '@/stores/settings';
import { space } from '@/theme/tokens';

function AsyncSelect({ field, values, value, onChange, error }: { field: FieldDef; values: FormValues; value: string | null; onChange: (v: string | null) => void; error?: string }) {
  const [opts, setOpts] = useState<Option[]>(Array.isArray(field.options) ? field.options : []);
  const key = field.optionsKey ? field.optionsKey(values) : '';
  useEffect(() => {
    if (typeof field.options === 'function') field.options(values).then(setOpts).catch(() => setOpts([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <SelectField label={field.label} value={value} onChange={onChange} options={opts} error={error} hint={field.hint} allowEmpty={field.allowEmpty || !field.required} placeholder={opts.length ? 'Select' : 'Nothing to choose yet'} />;
}

export default function EditEntity() {
  const params = useLocalSearchParams<Record<string, string>>();
  const { entity, id } = params;
  const cfg = ENTITIES[entity ?? ''];
  const currency = getSettings().currency;
  const [loaded, setLoaded] = useState(false);
  const [missing, setMissing] = useState(false);
  const isNew = !id;

  const resolver: Resolver<FormValues> = useMemo(() => async (values) => {
    if (!cfg) return { values, errors: {} };
    const parsed = buildSchema(cfg.fields, currency, values).safeParse(values);
    const errors: Record<string, { type: string; message: string }> = {};
    if (!parsed.success) for (const i of parsed.error.issues) { const k = String(i.path[0]); if (!errors[k]) errors[k] = { type: 'validate', message: i.message }; }
    const extra = cfg.validate?.(values);
    if (extra) for (const [k, m] of Object.entries(extra)) errors[k] = { type: 'validate', message: m };
    return Object.keys(errors).length ? { values: {}, errors } : { values, errors: {} };
  }, [cfg, currency]);

  const { control, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<FormValues>({ resolver, defaultValues: {} });
  const values = useWatch({ control }) as FormValues;

  useEffect(() => {
    (async () => {
      if (!cfg) return;
      const defaults = (await cfg.defaults?.(params)) ?? {};
      if (id) {
        const row = await cfg.repo.get(id);
        if (!row) { setMissing(true); setLoaded(true); return; }
        reset({ ...recordToForm(cfg.fields, row, defaults, currency), ...(cfg.toForm?.(row) ?? {}) });
      } else {
        reset(recordToForm(cfg.fields, null, defaults, currency));
      }
      setLoaded(true);
    })().catch((e) => Alert.alert('Error', (e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entity, id]);

  if (!cfg) return <Screen back><EmptyState icon="help-circle-outline" title="Unknown item type" /></Screen>;
  if (missing) return <Screen back><EmptyState icon="trash-outline" title="This item no longer exists" message="It may have been deleted on another device." /></Screen>;

  const save = handleSubmit(async (v) => {
    try {
      let rec = formToRecord(cfg.fields, v, currency);
      // pass through non-column helpers (e.g. log_expense) to transform/afterSave
      if (isNew && cfg.extra) rec = { ...rec, ...cfg.extra(params, v) };
      if (cfg.transform) rec = await cfg.transform(rec, v, isNew);
      let rid = id;
      if (isNew) rid = await cfg.repo.insert(rec);
      else await cfg.repo.update(id!, rec);
      await cfg.afterSave?.(rid!, rec, isNew);
      logActivity(isNew ? 'created' : 'updated', cfg.activityEntity, rid!, `${isNew ? 'Added' : 'Updated'} ${cfg.label(rec)}`);
      haptic('success');
      goBack();
    } catch (e) {
      haptic('error');
      Alert.alert("Couldn't save", (e as Error).message);
    }
  });

  const remove = () => {
    Alert.alert(`Delete ${cfg.noun.toLowerCase()}?`, 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try {
          const row = await cfg.repo.get(id!);
          await cfg.beforeDelete?.(id!);
          await cfg.repo.remove(id!);
          if (row) cleanupAttachments(row);
          logActivity('deleted', cfg.activityEntity, id!, `Deleted ${row ? cfg.label(row) : cfg.noun}`);
          haptic('warning');
          goBack();
        } catch (e) { Alert.alert("Couldn't delete", (e as Error).message); }
      } },
    ]);
  };

  return (
    <Screen back title={`${isNew ? 'New' : 'Edit'} ${cfg.noun.toLowerCase()}`} keyboard
      footer={loaded ? <Button title={isNew ? `Add ${cfg.noun.toLowerCase()}` : 'Save changes'} onPress={save} loading={isSubmitting} /> : undefined}>
      {!loaded ? <SkeletonList rows={5} /> : (
        <View>
          {cfg.fields.map((f) => {
            if (f.showIf && !f.showIf(values)) return null;
            const err = errors[f.name]?.message as string | undefined;
            const head = f.section ? <Txt key={`${f.name}-s`} variant="headline" style={{ marginTop: space.md, marginBottom: space.md }}>{f.section}</Txt> : null;
            return (
              <React.Fragment key={f.name}>
                {head}
                <Controller control={control} name={f.name} render={({ field }) => {
                  const val = field.value as string | null;
                  switch (f.type) {
                    case 'money': return <MoneyField label={f.label} value={val ?? ''} onChange={field.onChange} error={err} hint={f.hint} />;
                    case 'number': case 'decimal': return <NumberField label={f.label} value={val ?? ''} onChange={field.onChange} error={err} hint={f.hint} placeholder={f.placeholder} decimals={f.type === 'decimal'} />;
                    case 'date': case 'time': return <DateField mode={f.type} label={f.label} value={val} onChange={field.onChange} error={err} hint={f.hint} />;
                    case 'select': return <AsyncSelect field={f} values={values} value={val} onChange={field.onChange} error={err} />;
                    case 'image': return <ImageField label={f.label} value={val} onChange={field.onChange} />;
                    case 'switch': return <Card padded={false} style={{ paddingHorizontal: space.lg, marginBottom: space.lg }}><SwitchRow label={f.label} subtitle={f.hint} value={!!field.value} onChange={field.onChange} last /></Card>;
                    default: return (
                      <TextField label={f.label} value={val ?? ''} onChangeText={field.onChange} onBlur={field.onBlur} error={err} hint={f.hint} placeholder={f.placeholder}
                        multiline={f.type === 'multiline'} keyboardType={f.type === 'email' ? 'email-address' : 'default'} autoCapitalize={f.type === 'email' ? 'none' : 'sentences'} />
                    );
                  }
                }} />
              </React.Fragment>
            );
          })}
          {!isNew && <Button title={`Delete ${cfg.noun.toLowerCase()}`} variant="destructive" icon="trash-outline" onPress={remove} style={{ marginTop: space.md }} />}
        </View>
      )}
    </Screen>
  );
}
