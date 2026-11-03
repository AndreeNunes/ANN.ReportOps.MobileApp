import React, { useCallback, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import InfoBanner from '../../../components/InfoBanner';
import { getNeedsAssessmentById } from '../../../storage/needs_assessment';
import { NAMEPLATES } from '../../../storage/types/needs_assessment';
import styles from './styles';

export default function NeedsPlates({ navigation, route }) {
  const referenceId = route.params?.idReport;
  const [assessment, setAssessment] = useState(null);
  useFocusEffect(useCallback(() => {
    getNeedsAssessmentById(referenceId).then(setAssessment);
  }, [referenceId]));
  return <ScrollView style={styles.page} contentContainerStyle={styles.content}>
    <InfoBanner storageKey="@banner_needs_plates" message="Registre as plaquetas para identificar modelos e especificações." />
    <Text style={[styles.sectionTitle, { marginTop: 16 }]}>Identificação de plaquetas</Text>
    {NAMEPLATES.map(([key, title]) => {
      const count = (assessment?.photos || []).filter(photo => photo.group === key).length;
      return <TouchableOpacity key={key} style={styles.topic} onPress={() => navigation.navigate('NeedsGallery', { idReport: referenceId, group: key, title })}>
        <View style={styles.topicIcon}><Ionicons name="albums-outline" size={18} color="#082481" /></View>
        <View style={styles.topicBody}><Text style={styles.topicTitle}>{title}</Text><Text style={styles.topicSubtitle}>{count ? `${count} ${count === 1 ? 'foto' : 'fotos'}` : 'Adicionar fotos'}</Text></View>
        <Ionicons name="chevron-forward" size={24} color="#082481" />
      </TouchableOpacity>;
    })}
  </ScrollView>;
}
