import { StyleSheet } from 'react-native';

const navy = '#082481';
const deep = '#0c2168';
const line = 'rgba(8,36,129,0.18)';

export default StyleSheet.create({
  page: { flex: 1, backgroundColor: '#fff' },
  content: { paddingTop: 16, paddingHorizontal: 12, paddingBottom: 72 },
  summary: { backgroundColor: 'rgba(8,36,129,0.08)', borderWidth: 1, borderColor: 'rgba(8,36,129,0.24)', borderRadius: 12, padding: 12, marginTop: 12, marginBottom: 16, gap: 7 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  summaryLabel: { width: 86, fontFamily: 'Inter-SemiBold', color: deep, fontSize: 12 },
  summaryValue: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 14, color: '#333' },
  sectionTitle: { fontFamily: 'Inter-Bold', fontSize: 14, color: deep, marginBottom: 9 },
  topic: { flexDirection: 'row', alignItems: 'center', minHeight: 68, padding: 12, marginBottom: 12, borderRadius: 12, borderWidth: 1, borderColor: line, backgroundColor: '#fff', elevation: 1 },
  topicIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,36,129,0.10)' },
  topicBody: { flex: 1, marginLeft: 12 },
  topicTitle: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: '#333' },
  topicSubtitle: { fontFamily: 'Inter-Regular', fontSize: 12, color: '#6b7280', marginTop: 2 },
  actions: { marginTop: 6, gap: 12 },
  card: { borderWidth: 1, borderColor: line, borderRadius: 12, padding: 14, marginBottom: 12, backgroundColor: '#fff' },
  cardTitle: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: '#333' },
  cardSub: { fontFamily: 'Inter-Regular', fontSize: 12, color: '#64748b', marginTop: 3 },
  badge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: '#eaf2ff' },
  choiceRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  choice: { flex: 1, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 9, paddingVertical: 10, alignItems: 'center' },
  choiceOn: { borderColor: navy, backgroundColor: 'rgba(8,36,129,0.08)' },
  choiceText: { fontFamily: 'Inter-SemiBold', color: '#64748b' },
  choiceTextOn: { color: navy },
  photoLink: { marginTop: 12, borderWidth: 1, borderColor: 'rgba(8,36,129,.25)', borderRadius: 9, backgroundColor: '#f7faff', padding: 11 },
  photoLinkText: { color: navy, fontFamily: 'Inter-SemiBold', fontSize: 12 },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  photoItem: { width: '31.5%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: '#e2e8f0' },
  photo: { width: '100%', height: '100%' },
  photoBadge: { position: 'absolute', right: 5, top: 5, borderRadius: 12, backgroundColor: 'rgba(16,42,67,.72)', padding: 4 },
  empty: { minHeight: 230, borderWidth: 1, borderStyle: 'dashed', borderColor: '#c9d6e2', borderRadius: 18, padding: 24, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  emptyTitle: { color: '#243b53', fontFamily: 'Inter-SemiBold', fontSize: 16, marginTop: 10 },
  emptyText: { color: '#627d98', fontFamily: 'Inter-Regular', fontSize: 13, textAlign: 'center', marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bottomActions: { flexDirection: 'row', gap: 12, padding: 16, borderTopWidth: 1, borderTopColor: '#e5e7eb' },
  action: { flex: 1, minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  actionText: { fontFamily: 'Inter-Bold', fontSize: 14 },
});
