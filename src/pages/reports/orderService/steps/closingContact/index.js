import { ActivityIndicator, Alert, FlatList, Text, TouchableOpacity, View } from 'react-native';
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { getAllCompanyContacts } from '../../../../../service/companyContacts';
import { getCompanyContacts } from '../../../../../storage/company_contacts';
import { updateOrderService } from '../../../../../storage/order_service';
import { updateReport } from '../../../../../storage/report';
import Button from '../../../../../components/Button';

export default function ClosingContact({ route, navigation }) {
  const orderServiceId = route.params?.id;
  const company = route.params?.company;
  const companyId = company?.id;
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    if (!companyId) { setLoading(false); return; }
    setLoading(true);
    try {
      const cached = await getCompanyContacts(companyId);
      setContacts(cached);
      setLoading(false);
      setRefreshing(true);
      setContacts(await getAllCompanyContacts(companyId));
    } catch (e) { Alert.alert('Erro', e?.message || 'Não foi possível carregar os clientes.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, [companyId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const select = async contact => {
    await updateOrderService(orderServiceId, { closing_contact_id: contact.id, closing_contact: contact, closing_responsible: contact.name });
    await updateReport(orderServiceId, { sync: false });
    navigation.goBack();
  };
  const refreshHint = refreshing ? <View style={{ flexDirection: 'row', alignItems: 'center', paddingBottom: 12 }}><ActivityIndicator size="small" color="#082481" /><Text style={{ color: '#64748b', marginLeft: 8 }}>Atualizando clientes...</Text></View> : null;
  return <View style={{ flex: 1, padding: 18, backgroundColor: '#fff' }}><Text style={{ color: '#475569', marginBottom: 14 }}>Selecione o cliente responsável pelo encerramento.</Text>{loading && !contacts.length ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator size="large" color="#082481" /><Text style={{ marginTop: 12, color: '#64748b' }}>Carregando clientes...</Text></View> : <FlatList data={contacts} onRefresh={load} refreshing={false} keyExtractor={item => item.id} ListHeaderComponent={refreshHint} ListEmptyComponent={<Text style={{ textAlign: 'center', color: '#64748b', marginTop: 28 }}>{companyId ? 'Nenhum cliente disponível para esta empresa.' : 'Selecione uma empresa na ordem de serviço para escolher um cliente.'}</Text>} renderItem={({ item }) => <TouchableOpacity onPress={() => select(item)} style={{ padding: 15, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, marginBottom: 10, flexDirection: 'row', alignItems: 'center' }}><Ionicons name="person-circle-outline" size={30} color="#082481" /><View style={{ marginLeft: 12, flex: 1 }}><Text style={{ fontFamily: 'Inter-SemiBold', color: '#0f172a' }}>{item.name}</Text><Text style={{ color: '#64748b', marginTop: 3 }}>{item.signature_local_uri ? 'Assinatura disponível offline' : 'Sem assinatura disponível'}</Text></View><Ionicons name="chevron-forward" size={22} color="#64748b" /></TouchableOpacity>} />}<Button title="Gerenciar clientes" variant="secondary" onPress={() => companyId ? navigation.navigate('CompanyContacts', { company }) : Alert.alert('Atenção', 'Selecione uma empresa na ordem de serviço antes de gerenciar clientes.')} /></View>;
}
