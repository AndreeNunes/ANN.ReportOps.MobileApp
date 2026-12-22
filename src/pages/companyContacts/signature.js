import { Alert } from 'react-native';
import { useState } from 'react';
import { CommonActions } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system/legacy';
import SignaturePad from '../../components/SignaturePad';

export default function CompanyContactSignature({ route, navigation }) {
  const [saving, setSaving] = useState(false);
  const save = async dataUrl => {
    if (saving) return;
    try {
      setSaving(true);
      const temp = `${FileSystem.cacheDirectory}contact-signature-${Date.now()}-${Math.random().toString(36).slice(2)}.png`;
      await FileSystem.writeAsStringAsync(temp, dataUrl.replace('data:image/png;base64,', ''), { encoding: FileSystem.EncodingType.Base64 });
      navigation.dispatch({ ...CommonActions.setParams({ draftSignature: temp }), source: route.params.formKey });
      navigation.goBack();
    } catch (error) { Alert.alert('Erro', error?.message || 'Não foi possível adicionar a assinatura.'); }
    finally { setSaving(false); }
  };
  return <SignaturePad descriptionText="Assinatura do cliente" onSave={save} saving={saving} />;
}
