import AsyncStorage from "@react-native-async-storage/async-storage";
import { getCurrentDate } from "../util/date";
import { addOrderService, addOrderServiceFromServer, getOrderService, getOrderServiceById, removeOrderService, replaceAllOrderServices } from "./order_service";
import { ORDEM_SERVICE } from "./types/ordem_service";
import { REPORT } from "./types/report";
import { addNeedsAssessment, getNeedsAssessmentById, getNeedsAssessments, mapRemoteNeedsAssessment, removeNeedsAssessment, replaceAllNeedsAssessments, updateNeedsAssessment } from "./needs_assessment";
import uuid from 'react-native-uuid';


const STORAGE_KEY = "@report_list";

export async function getReport() {
    const response = await AsyncStorage.getItem(STORAGE_KEY);

    return response ? JSON.parse(response) : [];
}

export async function getReportById(id) {
    const reports = await getReport();

    return reports.find(r => r.id === id);
}

export async function getReportByRemoteId(remoteId) {
    if (!remoteId) return null;
    const reports = await getReport();
    return reports.find(r => r.remote_id === remoteId);
}

export async function addReport() {
    const reports = await getReport();

    const id = uuid.v4();
    
    const idOrderService = await addOrderService(ORDEM_SERVICE);

    const date = getCurrentDate();

    const report = {
        ...REPORT,
        id: id,
        id_report: idOrderService,
        created_at: date,
        type: 'ORDEM_SERVICE',
    }

    reports.push(report);

    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(reports));

    return report;
}

export async function addNeedsAssessmentReport(company) {
    if (!company?.id) throw new Error('Selecione a empresa do relatório.');
    const idReference = await addNeedsAssessment(company);
    const report = {
        ...REPORT,
        id: String(uuid.v4()),
        id_report: idReference,
        type: 'NEEDS_ASSESSMENT',
        company_id: company.id,
        company_name: company.name || '',
        created_at: getCurrentDate(),
    };
    const list = await getReport();
    list.push(report);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    return report;
}

function mapRemoteToOrderService(remote) {
    if (!remote || typeof remote !== 'object') {
        return { ...ORDEM_SERVICE };
    }

    return {
        ...ORDEM_SERVICE,
        ...remote,
        company: remote?.company ?? null,
        equipament: remote?.equipament ?? null,
        attachments: [],
        signature: null,
        cr_hot_air_duct_ok: remote?.cr_hot_air_duct_ok == null ? null : remote?.cr_hot_air_duct_ok == 1 ? true : false,
        cr_hot_air_duct_regularized: remote?.cr_hot_air_duct_regularized == null ? null : remote?.cr_hot_air_duct_regularized == 1 ? true : false,
        cr_room_temp_vent_ok: remote?.cr_room_temp_vent_ok == null ? null : remote?.cr_room_temp_vent_ok == 1 ? true : false,
        cr_room_notes: remote?.cr_room_notes ?? null,
        cr_accident_risk: remote?.cr_accident_risk == null ? null : remote?.cr_accident_risk == 1 ? true : false,
        cr_electrical_install_ok: remote?.cr_electrical_install_ok == null ? null : remote?.cr_electrical_install_ok == 1 ? true : false,
        cr_grounding_ok: remote?.cr_grounding_ok == null ? null : remote?.cr_grounding_ok == 1 ? true : false,
        cr_room_lighting_ok: remote?.cr_room_lighting_ok == null ? null : remote?.cr_room_lighting_ok == 1 ? true : false,
        cr_service_outlet_220v: remote?.cr_service_outlet_220v == null ? null : remote?.cr_service_outlet_220v == 1 ? true : false,
        cr_air_point_for_cleaning: remote?.cr_air_point_for_cleaning == null ? null : remote?.cr_air_point_for_cleaning == 1 ? true : false,
        cr_water_point_available: remote?.cr_water_point_available == null ? null : remote?.cr_water_point_available == 1 ? true : false,
        cr_distancing_ok: remote?.cr_distancing_ok == null ? null : remote?.cr_distancing_ok == 1 ? true : false,
        cr_compressor_ok: remote?.cr_compressor_ok == null ? null : remote?.cr_compressor_ok == 1 ? true : false,
    };
}

export async function addReportFromServer(report, existingReports) {
    const existingReport = existingReports.find(r => r.id === report.report?.id);

    if (existingReport) {
        existingReports.splice(existingReports.indexOf(existingReport), 1);
        await removeOrderService(existingReport.id_report);
    }
    
    const newReport = {
        ...REPORT,
        id: report.report?.id,
        created_at: report.report?.created_at,
        id_report: report.ordem_service?.id,
        OS_number: report.ordem_service?.OS_number,
        company_name: report.ordem_service?.company?.name,
        equipament_name: report.ordem_service?.equipament?.name,
        sync: true,
    };

    existingReports.push(newReport);

    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(existingReports));

    const orderServiceDto = mapRemoteToOrderService(report?.ordem_service);

    await addOrderServiceFromServer(orderServiceDto);

    return newReport;
}

// Versão em lote do addReportFromServer: faz todo o processamento em memória
// e grava no AsyncStorage apenas uma vez (relatórios e ordens de serviço),
// evitando o custo O(n²) de ler/serializar/escrever as listas a cada item.
export async function addReportsFromServer(serverReports, { replaceExistingWithServer = false } = {}) {
    const reportMap = new Map((await getReport()).map(item => [item.id, item]));
    const osMap = new Map((await getOrderService()).map(item => [item.id, item]));
    const needsMap = new Map((await getNeedsAssessments()).map(item => [item.id, item]));

    for (const entry of serverReports) {
        const serverReport = entry.report;
        if (!serverReport?.id || !serverReport?.id_reference) continue;
        const existing = reportMap.get(serverReport.id);
        // Background imports preserve offline edits. An explicit server sync can
        // intentionally replace them with the server's current version.
        if (existing && existing.sync === false && !replaceExistingWithServer) continue;

        const isNeeds = serverReport.type === 'NEEDS_ASSESSMENT';
        const reference = isNeeds ? entry.needs_assessment : entry.ordem_service;
        if (!reference) continue;
        const previousReference = isNeeds
            ? needsMap.get(serverReport.id_reference)
            : osMap.get(serverReport.id_reference);
        const nextReport = {
            ...REPORT,
            id: serverReport.id,
            id_report: serverReport.id_reference,
            type: serverReport.type || 'ORDEM_SERVICE',
            created_at: serverReport.created_at,
            company_id: reference.company?.id || reference.id_company || '',
            company_name: reference.company?.name || '',
            equipament_name: reference.equipament?.name || '',
            OS_number: isNeeds ? '' : reference.OS_number,
            sync: true,
        };
        reportMap.set(nextReport.id, nextReport);
        if (isNeeds) {
            needsMap.set(reference.id, mapRemoteNeedsAssessment(
                reference, entry.media_manifest || [], previousReference
            ));
        } else {
            const orderServiceDto = mapRemoteToOrderService(reference);
            // Keep download metadata even when replacing edits with server data.
            // The manifest below remains authoritative for additions/removals.
            orderServiceDto.mediaCache = previousReference?.media || previousReference?.mediaCache || null;
            orderServiceDto.mediaManifest = entry.media_manifest;
            // Preserve cached files only during a non-destructive background import.
            if (previousReference?.media && !replaceExistingWithServer) {
                orderServiceDto.media = previousReference.media;
                orderServiceDto.attachments = previousReference.attachments || [];
                orderServiceDto.attachments_notes = previousReference.attachments_notes || {};
                orderServiceDto.signature = previousReference.signature || null;
            }
            osMap.set(orderServiceDto.id, orderServiceDto);
        }
    }

    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([...reportMap.values()]));
    await replaceAllOrderServices([...osMap.values()]);
    await replaceAllNeedsAssessments([...needsMap.values()]);
}

export async function replaceNeedsFromServer(entry) {
    const serverReport = entry?.report;
    const reference = entry?.needs_assessment;
    if (!serverReport?.id || !reference?.id) throw new Error('Levantamento remoto incompleto.');
    const reports = await getReport();
    const needsList = await getNeedsAssessments();
    const local = needsList.find(item => item.id === reference.id);
    const nextNeeds = mapRemoteNeedsAssessment(reference, entry.media_manifest || [], local);
    const nextReport = {
        ...REPORT,
        id: serverReport.id,
        id_report: reference.id,
        type: 'NEEDS_ASSESSMENT',
        created_at: serverReport.created_at,
        company_id: reference.company?.id || reference.id_company,
        company_name: reference.company?.name || '',
        equipament_name: reference.equipament?.name || '',
        sync: true,
    };
    await replaceAllNeedsAssessments([
        ...needsList.filter(item => item.id !== reference.id), nextNeeds,
    ]);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([
        ...reports.filter(item => item.id !== serverReport.id), nextReport,
    ]));
    return { report: nextReport, assessment: nextNeeds };
}

export async function updateReport(id, partialDto) {
    const reports = await getReport();

    const report = reports.find(r => r.id_report === id);

    if (!report) {
        return null;
    }

    const newReport = {
        ...report,
        ...partialDto,
    }

    reports[reports.indexOf(report)] = newReport;

    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(reports));

    return newReport;
}

export async function removeReport(id) {
  const reports = await getReport();
  const report = reports.find(r => r.id === id);
  if (!report) return false;
  if (report.id_report) {
    if (report.type === 'NEEDS_ASSESSMENT') await removeNeedsAssessment(report.id_report);
    else await removeOrderService(report.id_report);
  }
  const filtered = reports.filter(r => r.id !== id);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  return true;
}

export async function duplicateReport(id) {
  const reports = await getReport();
  const original = reports.find(item => item.id === id);
  if (!original) return null;
  const isNeeds = original.type === 'NEEDS_ASSESSMENT';
  let referenceId;
  if (isNeeds) {
    const source = await getNeedsAssessmentById(original.id_report);
    if (!source?.company) return null;
    referenceId = await addNeedsAssessment(source.company);
    await updateNeedsAssessment(referenceId, {
      ...source,
      id: referenceId,
      photos: [],
      baseMedia: [],
      remote_updated_at: null,
    });
  } else {
    const source = await getOrderServiceById(original.id_report);
    referenceId = await addOrderService({ ...(source || {}) });
  }
  const report = {
    ...REPORT,
    id: String(uuid.v4()),
    id_report: referenceId,
    type: isNeeds ? 'NEEDS_ASSESSMENT' : 'ORDEM_SERVICE',
    created_at: getCurrentDate(),
    OS_number: isNeeds ? '' : original.OS_number || '',
    company_id: original.company_id || '',
    company_name: original.company_name || '',
    equipament_name: original.equipament_name || '',
  };
  reports.push(report);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(reports));
  return report;
}
