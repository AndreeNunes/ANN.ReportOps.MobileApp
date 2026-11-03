import React, { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import Button from '../../../components/Button';
import InfoBanner from '../../../components/InfoBanner';
import { getAllEquipaments } from '../../../service/equipament';
import { getNeedsAssessmentById, updateNeedsAssessment } from '../../../storage/needs_assessment';
import { updateReport } from '../../../storage/report';
import styles from './styles';

export default function NeedsEquipment({ navigation, route }) {
  const referenceId = route.params?.idReport;
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const assessment = await getNeedsAssessmentById(referenceId);
      if (!assessment?.company?.id) throw new Error('Empresa do relatório não encontrada.');
      const result = await getAllEquipaments(assessment.company.id);
      if (!result.success) throw new Error('Equipamentos indisponíveis. Conecte-se uma vez para criar o cache offline.');
      setItems(result.data || []);
      setSelected(assessment.equipament || null);
    } catch (e) {
      setError(e.message || 'Não foi possível carregar equipamentos.');
    } finally {
      setLoading(false);
    }
  }, [referenceId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = async () => {
    if (!selected) return;
    await updateNeedsAssessment(referenceId, { equipament: selected });
    await updateReport(referenceId, { equipament_name: selected.name || '', sync: false });
    navigation.goBack();
  };
  const filtered = items.filter(item => (item.name || '').toLowerCase().includes(query.toLowerCase()));
  return <KeyboardAvoidingView
    style={styles.page}
    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
  >
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <InfoBanner storageKey="@banner_needs_equipment" message="Selecione um equipamento da empresa vinculada a este relatório." />
      <TextInput value={query} onChangeText={setQuery} placeholder="Pesquisar equipamento" style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 12, marginVertical: 16, fontFamily: 'Inter-Regular' }} />
      {loading && <ActivityIndicator size="large" color="#082481" />}
      {!!error && <View style={styles.card}><Text style={styles.cardTitle}>{error}</Text><TouchableOpacity onPress={load} style={{ marginTop: 10 }}><Text style={{ color: '#082481' }}>Tentar novamente</Text></TouchableOpacity></View>}
      {!loading && !error && filtered.map(item => <TouchableOpacity key={item.id} style={[styles.card, styles.row]} onPress={() => setSelected(item)} activeOpacity={0.7}>
        <Ionicons name="construct-outline" size={22} color="#082481" />
        <View style={{ flex: 1 }}><Text style={styles.cardTitle}>{item.name}</Text><Text style={styles.cardSub}>{item.compressor_unit_model || item.serial_number || 'Equipamento cadastrado'}</Text></View>
        <Ionicons name={selected?.id === item.id ? 'checkmark-circle' : 'chevron-forward'} size={23} color="#082481" />
      </TouchableOpacity>)}
      {!loading && !error && !filtered.length && <Text style={styles.emptyText}>Nenhum equipamento encontrado para esta empresa.</Text>}
    </ScrollView>
    <View style={{ padding: 16, borderTopWidth: 1, borderColor: '#e5e7eb' }}><Button title="Salvar" disabled={!selected} onPress={save} /></View>
  </KeyboardAvoidingView>;
}
