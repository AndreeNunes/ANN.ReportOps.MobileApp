import { Alert, Text, View } from 'react-native';
import { useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import Button from '../../components/Button';
import KeyboardAwareForm from '../../components/KeyboardAwareForm';
import TextInput from '../../components/TextInput';
import { saveTechnician, saveTechnicianSignature } from '../../service/technicians';

export default function TechnicianForm({ route, navigation }) {
  const old = route.params?.technician;
  const draftSignature = route.params?.draftSignature;
  const savedId = useRef(old?.id);
  const [name, setName] = useState(old?.name || '');
  const [phone, setPhone] = useState(old?.phone || '');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (saving) return;
    try {
      setSaving(true);
      const technician = await saveTechnician({ id: savedId.current, name, email: old?.email, phone }, { deferSync: Boolean(draftSignature) });
      savedId.current = technician.id;
      if (draftSignature) await saveTechnicianSignature(technician.id, draftSignature);
      navigation.goBack();
    } catch (error) { Alert.alert('Erro', error?.message || 'Não foi possível salvar o técnico.'); }
    finally { setSaving(false); }
  };
  return <KeyboardAwareForm style={{ flex: 1, padding: 18, backgroundColor: '#fff' }} contentContainerStyle={{ paddingBottom: 48 }}>
    <TextInput label="Nome" value={name} onChangeText={setName} placeholder="Nome do técnico" autoCapitalize="words" />
    <View style={{ height: 18 }} />
    <TextInput label="Telefone" value={phone} onChangeText={setPhone} placeholder="(00) 00000-0000" keyboardType="phone-pad" />
    <View style={{ height: 26 }} />
    <Button title={draftSignature || old?.signature_local_uri ? 'Alterar assinatura' : 'Adicionar assinatura'} variant="secondary" onPress={() => navigation.navigate('TechnicianSignature', { formKey: route.key })} leftIcon={<Ionicons name="create-outline" size={21} color="#082481" />} />
    {draftSignature && <Text style={{ color: '#15803d', marginTop: 8 }}>Assinatura adicionada. Salve o técnico para confirmar.</Text>}
    <View style={{ height: 14 }} />
    <Button title="Salvar técnico" onPress={save} loading={saving} />
  </KeyboardAwareForm>;
}
