import { Alert, Text, View } from 'react-native';
import { useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';

import Button from '../../components/Button';
import KeyboardAwareForm from '../../components/KeyboardAwareForm';
import TextInput from '../../components/TextInput';
import { saveCompanyContact, saveCompanyContactSignature } from '../../service/companyContacts';

export default function CompanyContactForm({ route, navigation }) {
  const company = route.params?.company;
  const existing = route.params?.contact;
  const draftSignature = route.params?.draftSignature;
  const savedId = useRef(existing?.id);
  const [name, setName] = useState(existing?.name || '');
  const [phone, setPhone] = useState(existing?.phone || '');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    try {
      setSaving(true);
      const contact = await saveCompanyContact(company.id, { id: savedId.current, name, email: existing?.email, phone }, { deferSync: Boolean(draftSignature) });
      savedId.current = contact.id;
      if (draftSignature) await saveCompanyContactSignature(company.id, contact.id, draftSignature);
      navigation.goBack();
    } catch (error) { Alert.alert('Erro', error?.message || 'Não foi possível salvar o cliente.'); }
    finally { setSaving(false); }
  };
  return <KeyboardAwareForm style={{ flex: 1, padding: 18, backgroundColor: '#fff' }} contentContainerStyle={{ paddingBottom: 48 }}>
    <TextInput label="Nome" value={name} onChangeText={setName} placeholder="Nome do cliente" autoCapitalize="words" />
    <View style={{ height: 18 }} />
    <TextInput label="Telefone" value={phone} onChangeText={setPhone} placeholder="(00) 00000-0000" keyboardType="phone-pad" />
    <View style={{ height: 26 }} />
    <Button title={draftSignature || existing?.signature_local_uri ? 'Alterar assinatura' : 'Adicionar assinatura'} variant="secondary" onPress={() => navigation.navigate('CompanyContactSignature', { formKey: route.key })} leftIcon={<Ionicons name="create-outline" size={21} color="#082481" />} />
    {draftSignature && <Text style={{ color: '#15803d', marginTop: 8 }}>Assinatura adicionada. Salve o cliente para confirmar.</Text>}
    <View style={{ height: 14 }} />
    <Button title="Salvar cliente" onPress={save} loading={saving} />
  </KeyboardAwareForm>;
}
