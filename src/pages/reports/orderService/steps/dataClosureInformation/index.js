import { View, Text, TouchableOpacity } from "react-native";
import styles from "./styles";
import { updateOrderService } from "../../../../../storage/order_service";
import DateTimePickerField from "../../../../../components/DateTimePickerField";
import TextInput from "../../../../../components/TextInput";
import Button from "../../../../../components/Button";
import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { getOrderServiceById } from "../../../../../storage/order_service";
import { updateReport } from "../../../../../storage/report";
import { Ionicons } from "@expo/vector-icons";
import MaskedInput from "../../../../../components/MaskedInput";
import KeyboardAwareForm from "../../../../../components/KeyboardAwareForm";

export default function DataClosureInformation({ route, navigation }) {
    const id = route?.params?.id || null;
    const orderService = route?.params?.orderService || null;

    const [OS_number, setOS_number] = useState(null);
    const [closingStartTime, setClosingStartTime] = useState(null);
    const [closingEndTime, setClosingEndTime] = useState(null);
    const [closingResponsible, setClosingResponsible] = useState(null);
    const [closingResponsibleTechnician, setClosingResponsibleTechnician] = useState(null);
    const [technicianIds, setTechnicianIds] = useState([]);
    const [closingNotes, setClosingNotes] = useState(null);

    const populate = useCallback((current) => {
        if (current) {
            setOS_number(current.OS_number);
            setClosingStartTime(current.closing_start_time ? new Date(current.closing_start_time) : null);
            setClosingEndTime(current.closing_end_time ? new Date(current.closing_end_time) : null);
            setClosingResponsible(current.closing_responsible);
            setClosingResponsibleTechnician(current.closing_technician_responsible);
            setTechnicianIds(current.closing_technician_ids || []);

            setClosingNotes(current.closing_notes);
        }
    }, []);

    useEffect(() => { populate(orderService); }, [orderService, populate]);
    useFocusEffect(useCallback(() => { getOrderServiceById(id).then(populate); }, [id, populate]));

    const handleSave = async () => {
        if (!id) {
            return;
        }

        await updateOrderService(id, {
            OS_number: OS_number,
            closing_start_time: closingStartTime,
            closing_end_time: closingEndTime,
            closing_responsible: closingResponsible,
            closing_technician_responsible: closingResponsibleTechnician,
            closing_technician_ids: technicianIds,
            closing_notes: closingNotes,
        });

        await updateReport(id, {
            OS_number: OS_number,
            sync: false,
        });

        navigation.goBack();
    }

    return (
        <KeyboardAwareForm
            style={styles.container}
            contentContainerStyle={{ paddingBottom: 64 }}
        >

                <MaskedInput
                    label="Número da OS"
                    placeholder="Digite o número da OS"
                    value={OS_number}
                    onChangeText={setOS_number}
                    pattern={"########-##"}
                    keyboardType="number-pad"
                />

                <View style={{ height: 16 }} />

                <DateTimePickerField
                    label="Data de início"
                    value={closingStartTime}
                    onChange={setClosingStartTime}
                />

                <View style={{ height: 16 }} />

                <DateTimePickerField
                    label="Data de fim"
                    value={closingEndTime}
                    onChange={setClosingEndTime}
                />

                <View style={{ height: 16 }} />

                <Text style={{ fontFamily: 'Inter-SemiBold', color: '#334155', marginBottom: 8 }}>Cliente responsável pelo encerramento</Text>
                <TouchableOpacity
                    onPress={() => navigation.navigate('ClosingContact', { id, company: orderService?.company })}
                    style={{ minHeight: 56, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: '#fff' }}
                >
                    <Text style={{ color: closingResponsible ? '#0f172a' : '#64748b', fontFamily: 'Inter-Regular' }}>{closingResponsible || 'Selecionar cliente'}</Text>
                </TouchableOpacity>
                <View style={{ height: 16 }} />

                <Text style={{ fontFamily: 'Inter-SemiBold', color: '#334155', marginBottom: 8 }}>Técnicos responsáveis</Text>
                <TouchableOpacity onPress={() => navigation.navigate('ClosingTechnicians', { id })} style={{ minHeight: 56, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: '#fff' }}>
                    <Text style={{ color: closingResponsibleTechnician ? '#0f172a' : '#64748b' }}>{closingResponsibleTechnician || 'Selecionar técnicos'}</Text>
                </TouchableOpacity>
                <View style={{ height: 16 }} />

                <TextInput
                    label="Observações"
                    placeholder="Digite as observações"
                    value={closingNotes}
                    onChangeText={setClosingNotes}
                    multiline={true}
                    numberOfLines={14}
                />

                <View style={{ height: 32 }} />

                <Button
                    title="Salvar"
                    onPress={handleSave}
                />
        </KeyboardAwareForm>
    )
}
