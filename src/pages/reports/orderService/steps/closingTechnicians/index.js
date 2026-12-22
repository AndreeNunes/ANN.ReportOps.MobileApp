import { ActivityIndicator, FlatList, Text, TouchableOpacity, View } from 'react-native';
import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { getAllTechnicians } from '../../../../../service/technicians';
import { getTechnicians } from '../../../../../storage/technicians';
import { getOrderServiceById, updateOrderService } from '../../../../../storage/order_service';
import { updateReport } from '../../../../../storage/report';
import Button from '../../../../../components/Button';

export default function ClosingTechnicians({ route, navigation }) {
  const id = route.params?.id;
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(true);
  const initialized = useRef(false);

  const load = useCallback(async () => {
    if (!initialized.current) {
      const os = await getOrderServiceById(id);
      setSelected(os?.closing_technician_ids || []);
      initialized.current = true;
    }
    setItems(await getTechnicians());
    setLoading(false);
    try { setItems(await getAllTechnicians()); } catch {}
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggle = item => setSelected(current => current.includes(item.id) ? current.filter(x => x !== item.id) : [...current, item.id]);
  const save = async () => {
    const chosen = items.filter(x => selected.includes(x.id));
    const names = chosen.map(x => x.name);
    const text = names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
    await updateOrderService(id, { closing_technician_ids: chosen.map(x => x.id), closing_technicians: chosen, closing_technician_responsible: text });
    await updateReport(id, { sync: false });
    navigation.goBack();
  };

  return <View style={{ flex: 1, padding: 18, backgroundColor: '#fff' }}>
    <Text style={{ color: '#475569', marginBottom: 14 }}>Selecione um ou mais técnicos responsáveis.</Text>
    {loading ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator size="large" color="#082481" /></View> : <FlatList data={items} keyExtractor={x => x.id} ListEmptyComponent={<Text style={{ textAlign: 'center', color: '#64748b', marginTop: 28 }}>Nenhum técnico disponível.</Text>} renderItem={({ item }) => {
      const active = selected.includes(item.id);
      return <TouchableOpacity onPress={() => toggle(item)} style={{ padding: 14, borderWidth: 1, borderColor: active ? '#082481' : '#e2e8f0', backgroundColor: active ? '#eff6ff' : '#fff', borderRadius: 12, marginBottom: 10, flexDirection: 'row', alignItems: 'center' }}><Ionicons name={active ? 'checkbox' : 'square-outline'} size={24} color="#082481" /><Text style={{ marginLeft: 12, flex: 1, color: '#0f172a', fontFamily: 'Inter-SemiBold' }}>{item.name}</Text></TouchableOpacity>;
    }} />}
    <Button title="Gerenciar técnicos" variant="secondary" onPress={() => navigation.navigate('Technicians')} />
    <View style={{ height: 10 }} />
    <Button title="Confirmar técnicos" onPress={save} />
  </View>;
}
