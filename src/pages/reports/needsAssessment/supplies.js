import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import InfoBanner from '../../../components/InfoBanner';
import { getNeedsAssessmentById, updateNeedsAssessment } from '../../../storage/needs_assessment';
import { updateReport } from '../../../storage/report';
import { SUPPLIES } from '../../../storage/types/needs_assessment';
import styles from './styles';

export default function NeedsSupplies({ navigation, route }) {
  const referenceId = route.params?.idReport;
  const [assessment, setAssessment] = useState(null);
  useFocusEffect(useCallback(() => {
    getNeedsAssessmentById(referenceId).then(setAssessment);
  }, [referenceId]));

  const setAnswer = async (key, value) => {
    const current = await getNeedsAssessmentById(referenceId);
    const photos = (current.photos || []).filter(photo => photo.group === key);
    const save = async () => {
      const changes = { [key]: value };
      if (value === false) changes.photos = current.photos.filter(photo => photo.group !== key);
      const next = await updateNeedsAssessment(referenceId, changes);
      await updateReport(referenceId, { sync: false });
      setAssessment(next);
    };
    if (value === false && photos.length) {
      Alert.alert('Remover fotos deste insumo?', 'Ao marcar Não, as fotos deste item serão removidas do relatório na próxima sincronização.', [
        { text: 'Cancelar', style: 'cancel' }, { text: 'Remover fotos', style: 'destructive', onPress: save },
      ]);
    } else await save();
  };
  const count = key => (assessment?.photos || []).filter(photo => photo.group === key).length;
  return <ScrollView style={styles.page} contentContainerStyle={styles.content}>
    <InfoBanner storageKey="@banner_needs_supplies" message="Marque Sim ou Não para cada insumo. Ao marcar Sim, você pode adicionar fotos." />
    <Text style={[styles.sectionTitle, { marginTop: 16 }]}>Identificação de insumos</Text>
    {SUPPLIES.map(([key, label]) => <View key={key} style={styles.card}>
      <View style={styles.row}><View style={styles.topicIcon}><Ionicons name="filter-outline" size={18} color="#082481" /></View><Text style={[styles.cardTitle, { flex: 1 }]}>{label}</Text></View>
      <View style={styles.choiceRow}>
        {[['Sim', true], ['Não', false]].map(([text, value]) => <TouchableOpacity key={text} style={[styles.choice, assessment?.[key] === value && styles.choiceOn]} onPress={() => setAnswer(key, value)}>
          <Text style={[styles.choiceText, assessment?.[key] === value && styles.choiceTextOn]}>{text}</Text>
        </TouchableOpacity>)}
      </View>
      {assessment?.[key] === true && <TouchableOpacity style={styles.photoLink} onPress={() => navigation.navigate('NeedsGallery', { idReport: referenceId, group: key, title: label })}>
        <Text style={styles.photoLinkText}>Fotos do item · {count(key) ? `${count(key)} ${count(key) === 1 ? 'foto' : 'fotos'}` : 'Adicionar fotos'}  ›</Text>
      </TouchableOpacity>}
    </View>)}
  </ScrollView>;
}
