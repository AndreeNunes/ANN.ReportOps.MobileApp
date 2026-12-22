import { ActivityIndicator, Alert, FlatList, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';

import Button from '../../components/Button';
import { deleteCompanyContact, getAllCompanyContacts } from '../../service/companyContacts';
import { getCompanyContacts } from '../../storage/company_contacts';

export default function CompanyContacts({ route, navigation }) {
  const company = route.params?.company;
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!company?.id) return;
    setLoading(true);
    try {
      const cached = await getCompanyContacts(company.id);
      setContacts(cached);
      setLoading(false);
      setRefreshing(true);
      setContacts(await getAllCompanyContacts(company.id));
    }
    catch (error) { Alert.alert('Erro', error?.message || 'Não foi possível carregar os clientes.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, [company?.id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const remove = contact => Alert.alert('Remover cliente', `Remover ${contact.name}?`, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Remover', style: 'destructive', onPress: async () => { await deleteCompanyContact(company.id, contact.id); load(); } },
  ]);

  return <View style={{ flex: 1, padding: 18, backgroundColor: '#fff' }}>
    <Text style={{ color: '#475569', marginBottom: 16 }}>Clientes cadastrados para {company?.name}. Eles ficam disponíveis offline após a sincronização.</Text>
    {loading && !contacts.length ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator size="large" color="#082481" /><Text style={{ color: '#64748b', marginTop: 12 }}>Carregando clientes...</Text></View> : <FlatList
      data={contacts}
      refreshing={false}
      onRefresh={load}
      keyExtractor={item => item.id}
      ListHeaderComponent={refreshing ? <View style={{ flexDirection: 'row', alignItems: 'center', paddingBottom: 12 }}><ActivityIndicator size="small" color="#082481" /><Text style={{ color: '#64748b', marginLeft: 8 }}>Atualizando clientes...</Text></View> : null}
      ListEmptyComponent={<Text style={{ color: '#64748b', textAlign: 'center', marginTop: 32 }}>Nenhum cliente cadastrado.</Text>}
      renderItem={({ item }) => <TouchableOpacity onPress={() => navigation.navigate('AddCompanyContact', { company, contact: item })} style={{ borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, padding: 14, marginBottom: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1 }}><Text style={{ fontFamily: 'Inter-SemiBold', color: '#0f172a', fontSize: 16 }}>{item.name}</Text><Text style={{ color: '#64748b', marginTop: 3 }}>{item.phone || 'Sem contato adicional'}</Text></View>
          <View style={{ alignItems: 'center', marginLeft: 10 }}><Ionicons name={item.signature_local_uri ? 'checkmark-circle' : 'alert-circle-outline'} size={23} color={item.signature_local_uri ? '#15803d' : '#b45309'} /><TouchableOpacity onPress={() => remove(item)} style={{ paddingTop: 9 }}><Ionicons name="trash-outline" size={19} color="#dc2626" /></TouchableOpacity></View>
        </View>
      </TouchableOpacity>}
    />}
    <Button title="Adicionar cliente" onPress={() => navigation.navigate('AddCompanyContact', { company })} leftIcon={<Ionicons name="person-add-outline" size={21} color="#fff" />} />
  </View>;
}
