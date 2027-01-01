import { useState, useEffect, useCallback, useMemo } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  ActivityIndicator, RefreshControl, Modal, ScrollView, TextInput,
} from 'react-native';
import { useAuth } from '@/src/context/AuthContext';
import { orderService } from '@/src/api/services';
import { Order, OrderStatus, PaymentMethod } from '@/src/types';
import { SafeAreaView } from 'react-native-safe-area-context';

const PRIMARY = '#3B82F6';
const AMBER   = '#D97706';

const formatARS = (n: number) =>
  '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const STATUS_CFG: Record<OrderStatus, { label: string; color: string; bg: string }> = {
  PENDIENTE:  { label: 'Pendiente',  color: '#D97706', bg: '#FEF3C7' },
  APROBADO:   { label: 'Aprobado',   color: '#059669', bg: '#ECFDF5' },
  RECHAZADO:  { label: 'Rechazado',  color: '#DC2626', bg: '#FEF2F2' },
  PRODUCCION: { label: 'Producción', color: '#2563EB', bg: '#EFF6FF' },
  LISTA:      { label: 'Lista',      color: '#7C3AED', bg: '#F5F3FF' },
  ENVIADO:    { label: 'Enviado',    color: '#0284C7', bg: '#E0F2FE' },
  ENTREGADO:  { label: 'Entregado',  color: '#374151', bg: '#F3F4F6' },
  CANCELADO:  { label: 'Cancelado',  color: '#6B7280', bg: '#F9FAFB' },
};

const PAYMENT_CFG: Record<PaymentMethod, { label: string; emoji: string; color: string; bg: string }> = {
  EFECTIVO:      { label: 'Efectivo',      emoji: '💵', color: '#059669', bg: '#ECFDF5' },
  CHEQUE:        { label: 'Cheque',        emoji: '📝', color: '#7C3AED', bg: '#F5F3FF' },
  TRANSFERENCIA: { label: 'Transferencia', emoji: '🏦', color: '#2563EB', bg: '#EFF6FF' },
};

const STATUS_OPTIONS: { key: OrderStatus | 'TODAS'; label: string; emoji: string }[] = [
  { key: 'TODAS',      label: 'Todas las órdenes', emoji: '📋' },
  { key: 'PENDIENTE',  label: 'Pendiente',          emoji: '⏳' },
  { key: 'APROBADO',   label: 'Aprobado',           emoji: '✅' },
  { key: 'PRODUCCION', label: 'En Producción',      emoji: '🏭' },
  { key: 'LISTA',      label: 'Lista',              emoji: '📦' },
  { key: 'ENVIADO',    label: 'Enviado',            emoji: '🚚' },
  { key: 'ENTREGADO',  label: 'Entregado',          emoji: '🎉' },
  { key: 'RECHAZADO',  label: 'Rechazado',          emoji: '❌' },
  { key: 'CANCELADO',  label: 'Cancelado',          emoji: '🚫' },
];

// ─── B.Caramelo helpers ───────────────────────────────────────
const BOLSA_WEIGHTS = ['4kg', '8kg', '16kg'];
const isBolsaWeight = (w?: string) =>
  !!w && BOLSA_WEIGHTS.some(bw => w.toLowerCase().replace(/\s/g, '').includes(bw));

// Calcula el estado B.Caramelo a nivel de orden
function orderBolsaStatus(order: Order): 'con' | 'sin' | null {
  const items = (order as any).items ?? [];
  const eligible = items.filter((i: any) => isBolsaWeight(i.weight || i.product_weight));
  if (!eligible.length) return null;
  return eligible.some((i: any) => i.bolsa_caramelo === true || i.bolsa_caramelo === 1)
    ? 'con' : 'sin';
}

// Badge pequeño para tarjeta en lista
function BolsaCardBadge({ order }: { order: Order }) {
  const bs = orderBolsaStatus(order);
  if (bs === null) return null;
  return bs === 'con'
    ? (
      <View style={b.badgeYes}>
        <Text style={b.badgeYesText}>🍬 B.C.</Text>
      </View>
    ) : (
      <View style={b.badgeNo}>
        <Text style={b.badgeNoText}>Sin B.C.</Text>
      </View>
    );
}

// Badge más detallado para el modal de detalle
function BolsaDetailBadge({ order }: { order: Order }) {
  const bs = orderBolsaStatus(order);
  if (bs === null) return null;
  return bs === 'con'
    ? (
      <View style={[b.badge, b.badgeYes]}>
        <Text style={b.badgeYesText}>🍬 Con B.Caramelo</Text>
      </View>
    ) : (
      <View style={[b.badge, b.badgeNo]}>
        <Text style={b.badgeNoText}>Sin B.Caramelo</Text>
      </View>
    );
}

// Badge por ítem individual en el modal de detalle
function ItemBolsaBadge({ item }: { item: any }) {
  if (!isBolsaWeight(item.weight || item.product_weight)) return null;
  const hasBolsa = item.bolsa_caramelo === true || item.bolsa_caramelo === 1;
  return hasBolsa
    ? <View style={b.itemYes}><Text style={b.itemYesText}>🍬 B.Caramelo</Text></View>
    : <View style={b.itemNo}><Text style={b.itemNoText}>Sin B.C.</Text></View>;
}

const b = StyleSheet.create({
  badge:        { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeYes:     { backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, borderWidth: 1, borderColor: '#FCD34D' },
  badgeYesText: { fontSize: 10, fontWeight: '700', color: '#92400E' },
  badgeNo:      { backgroundColor: '#F3F4F6', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, borderWidth: 1, borderColor: '#E5E7EB' },
  badgeNoText:  { fontSize: 10, fontWeight: '600', color: '#6B7280' },
  itemYes:      { backgroundColor: '#FEF3C7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10, marginTop: 3, alignSelf: 'flex-start' },
  itemYesText:  { fontSize: 10, fontWeight: '700', color: '#92400E' },
  itemNo:       { backgroundColor: '#F3F4F6', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10, marginTop: 3, alignSelf: 'flex-start' },
  itemNoText:   { fontSize: 10, fontWeight: '600', color: '#9CA3AF' },
});
// ─────────────────────────────────────────────────────────────

// ─── Status Picker ────────────────────────────────────────────
function StatusPicker({ value, onChange }: {
  value: OrderStatus | 'TODAS';
  onChange: (v: OrderStatus | 'TODAS') => void;
}) {
  const [open, setOpen] = useState(false);
  const current = STATUS_OPTIONS.find(o => o.key === value)!;
  const cfg = value !== 'TODAS' ? STATUS_CFG[value as OrderStatus] : null;

  return (
    <>
      <TouchableOpacity
        style={[styles.pickerBtn, cfg && { borderColor: cfg.color }]}
        onPress={() => setOpen(true)}
        activeOpacity={0.7}
      >
        <Text style={styles.pickerEmoji}>{current.emoji}</Text>
        <Text style={[styles.pickerLabel, cfg && { color: cfg.color }]}>{current.label}</Text>
        <Text style={styles.pickerArrow}>▾</Text>
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity style={styles.pickerOverlay} activeOpacity={1} onPress={() => setOpen(false)}>
          <View style={styles.pickerSheet}>
            <Text style={styles.pickerTitle}>Filtrar por estado</Text>
            {STATUS_OPTIONS.map(opt => {
              const optCfg = opt.key !== 'TODAS' ? STATUS_CFG[opt.key as OrderStatus] : null;
              const selected = value === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.pickerOption, selected && { backgroundColor: optCfg?.bg ?? '#EFF6FF' }]}
                  onPress={() => { onChange(opt.key); setOpen(false); }}
                >
                  <Text style={styles.pickerOptionEmoji}>{opt.emoji}</Text>
                  <Text style={[styles.pickerOptionLabel, selected && { color: optCfg?.color ?? PRIMARY, fontWeight: '700' }]}>
                    {opt.label}
                  </Text>
                  {selected && <Text style={[styles.pickerCheck, { color: optCfg?.color ?? PRIMARY }]}>✓</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

// ─── Detail Modal con B.Caramelo ──────────────────────────────
function OrderDetailModal({ order, visible, onClose }: {
  order: Order | null; visible: boolean; onClose: () => void;
}) {
  if (!order) return null;
  const sc = STATUS_CFG[order.status] ?? STATUS_CFG.PENDIENTE;
  const pm = order.payment_method ? PAYMENT_CFG[order.payment_method] : null;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.modalContainer}>
        <View style={styles.handle} />

        {/* Header */}
        <View style={styles.modalHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.modalOrderNum}>{order.order_number}</Text>
            <Text style={styles.modalCustomer}>{order.customer_name}</Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeBtnText}>✕</Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>

          {/* Badges: estado + pago + B.Caramelo */}
          <View style={styles.badgeRow}>
            <View style={[styles.badge, { backgroundColor: sc.bg }]}>
              <Text style={[styles.badgeText, { color: sc.color }]}>{sc.label}</Text>
            </View>
            {pm && (
              <View style={[styles.badge, { backgroundColor: pm.bg }]}>
                <Text style={styles.badgeEmoji}>{pm.emoji}</Text>
                <Text style={[styles.badgeText, { color: pm.color }]}>{pm.label}</Text>
              </View>
            )}
            <BolsaDetailBadge order={order} />
          </View>

          {/* Productos con badge por ítem */}
          {order.items && order.items.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>PRODUCTOS</Text>
              {order.items.map((item: any, i: number) => (
                <View
                  key={i}
                  style={[styles.itemRow, i === order.items!.length - 1 && { borderBottomWidth: 0 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{item.product_name}</Text>
                    <Text style={styles.itemSku}>SKU: {item.sku}</Text>
                    {/* Badge B.Caramelo por ítem */}
                    <ItemBolsaBadge item={item} />
                  </View>
                  <View style={styles.itemRight}>
                    <Text style={styles.itemQty}>×{item.quantity}</Text>
                    <Text style={styles.itemPrice}>{formatARS(item.subtotal ?? item.unit_price * item.quantity)}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* Total */}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>{formatARS(order.total)}</Text>
          </View>

          {/* Notas */}
          {order.notes ? (
            <View style={styles.notesBox}>
              <Text style={styles.notesLabel}>Notas</Text>
              <Text style={styles.notesText}>{order.notes}</Text>
            </View>
          ) : null}

          <Text style={styles.dateText}>
            Creada: {new Date(order.created_at).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })}
          </Text>
        </ScrollView>

        <View style={styles.modalFooter}>
          <TouchableOpacity style={styles.closeModalBtn} onPress={onClose}>
            <Text style={styles.closeModalBtnText}>Cerrar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

// ─── Screen ───────────────────────────────────────────────────
export default function OrdersScreen() {
  const { user }                    = useAuth();
  const [orders, setOrders]         = useState<Order[]>([]);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError]           = useState('');
  const [selected, setSelected]     = useState<Order | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [search, setSearch]         = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'TODAS'>('TODAS');

  const loadOrders = useCallback(async () => {
    try {
      setError('');
      const res = await orderService.getOrders({ limit: 100 });
      const list = (res as any)?.orders ?? (res.data as any)?.orders ?? [];
      setOrders(list);
    } catch {
      setError('No se pudieron cargar las órdenes');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => { loadOrders(); }, [loadOrders])
  );

  const onRefresh = () => { setRefreshing(true); loadOrders(); };

  const filtered = useMemo(() => {
    let list = orders;
    if (statusFilter !== 'TODAS') list = list.filter(o => o.status === statusFilter);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(o =>
        o.customer_name?.toLowerCase().includes(q) ||
        o.order_number?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [orders, search, statusFilter]);

  const openDetail = async (order: Order) => {
    try {
      const res = await orderService.getOrder(order.id);
      setSelected((res as any)?.order ?? (res.data as any) ?? order);
    } catch { setSelected(order); }
    setShowDetail(true);
  };

  const renderItem = ({ item: order }: { item: Order }) => {
    const sc = STATUS_CFG[order.status] ?? STATUS_CFG.PENDIENTE;
    const pm = order.payment_method ? PAYMENT_CFG[order.payment_method] : null;
    return (
      <TouchableOpacity style={styles.card} onPress={() => openDetail(order)} activeOpacity={0.7}>
        {/* Fila superior: N° orden + estado */}
        <View style={styles.cardTop}>
          <Text style={styles.orderNum}>{order.order_number}</Text>
          <View style={[styles.badge, { backgroundColor: sc.bg }]}>
            <Text style={[styles.badgeText, { color: sc.color }]}>{sc.label}</Text>
          </View>
        </View>

        {/* Nombre cliente */}
        <Text style={styles.customerName}>{order.customer_name}</Text>

        {/* Fila inferior: total + pago + B.Caramelo + fecha */}
        <View style={styles.cardBottom}>
          <Text style={styles.total}>{formatARS(order.total)}</Text>
          {pm && (
            <View style={[styles.badge, { backgroundColor: pm.bg }]}>
              <Text style={styles.badgeEmoji}>{pm.emoji}</Text>
              <Text style={[styles.badgeText, { color: pm.color }]}>{pm.label}</Text>
            </View>
          )}
          <BolsaCardBadge order={order} />
          <Text style={styles.date}>
            {new Date(order.created_at).toLocaleDateString('es-AR', { day: '2-digit', month: 'short' })}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.topBar}>
        <View>
          <Text style={styles.pageTitle}>Mis Órdenes</Text>
          <Text style={styles.pageSub}>{user?.email}</Text>
        </View>
      </View>

      {/* Buscador + filtro */}
      <View style={styles.toolbar}>
        <View style={styles.searchWrapper}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Cliente o N° orden..."
            placeholderTextColor="#9CA3AF"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={styles.clearIcon}>✕</Text>
            </TouchableOpacity>
          )}
        </View>
        <StatusPicker value={statusFilter} onChange={setStatusFilter} />
      </View>

      {!loading && !error && (
        <Text style={styles.countText}>
          {filtered.length} {filtered.length === 1 ? 'orden' : 'órdenes'}
        </Text>
      )}

      {loading ? (
        <View style={styles.centered}><ActivityIndicator size="large" color={PRIMARY} /></View>
      ) : error ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={loadOrders}>
            <Text style={styles.retryText}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={filtered.length === 0 ? styles.centered : styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', gap: 12 }}>
              <Text style={{ fontSize: 40 }}>🔍</Text>
              <Text style={styles.emptyText}>
                {search || statusFilter !== 'TODAS' ? 'Sin resultados' : 'No tenés órdenes todavía'}
              </Text>
            </View>
          }
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        />
      )}

      <OrderDetailModal
        order={selected}
        visible={showDetail}
        onClose={() => { setShowDetail(false); setSelected(null); }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:         { flex: 1, backgroundColor: '#F9FAFB' },
  topBar:            { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 10 },
  pageTitle:         { fontSize: 26, fontWeight: '800', color: '#111827' },
  pageSub:           { fontSize: 12, color: '#9CA3AF', marginTop: 2 },
  toolbar:           { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8, gap: 10 },
  searchWrapper:     { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, borderWidth: 1.5, borderColor: '#E5E7EB', paddingHorizontal: 12, height: 44 },
  searchIcon:        { fontSize: 14, marginRight: 6 },
  searchInput:       { flex: 1, fontSize: 14, color: '#111827' },
  clearIcon:         { fontSize: 12, color: '#9CA3AF', fontWeight: '700', paddingLeft: 4 },
  pickerBtn:         { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, borderWidth: 1.5, borderColor: '#E5E7EB', paddingHorizontal: 12, height: 44, gap: 6 },
  pickerEmoji:       { fontSize: 15 },
  pickerLabel:       { fontSize: 13, fontWeight: '600', color: '#374151' },
  pickerArrow:       { fontSize: 10, color: '#9CA3AF' },
  pickerOverlay:     { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  pickerSheet:       { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40 },
  pickerTitle:       { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 16 },
  pickerOption:      { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 12, borderRadius: 14, marginBottom: 4, gap: 12 },
  pickerOptionEmoji: { fontSize: 20 },
  pickerOptionLabel: { flex: 1, fontSize: 15, color: '#374151', fontWeight: '500' },
  pickerCheck:       { fontSize: 16, fontWeight: '700' },
  countText:         { fontSize: 12, color: '#9CA3AF', paddingHorizontal: 20, paddingBottom: 6, fontWeight: '500' },
  centered:          { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  errorText:         { color: '#DC2626', fontSize: 14, fontWeight: '600' },
  retryBtn:          { backgroundColor: PRIMARY, paddingHorizontal: 24, paddingVertical: 10, borderRadius: 12 },
  retryText:         { color: '#fff', fontWeight: '700' },
  emptyText:         { color: '#9CA3AF', fontSize: 15, fontWeight: '600' },
  list:              { padding: 16, paddingTop: 4 },
  card:              { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: '#F3F4F6', elevation: 2 },
  cardTop:           { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  orderNum:          { fontSize: 13, fontWeight: '700', color: PRIMARY, fontFamily: 'monospace' },
  customerName:      { fontSize: 15, fontWeight: '700', color: '#111827', marginBottom: 10 },
  cardBottom:        { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  total:             { fontSize: 15, fontWeight: '800', color: '#111827', flex: 1 },
  date:              { fontSize: 11, color: '#9CA3AF' },
  badge:             { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, gap: 4 },
  badgeText:         { fontSize: 11, fontWeight: '700' },
  badgeEmoji:        { fontSize: 11 },
  // Modal
  modalContainer:    { flex: 1, backgroundColor: '#fff' },
  handle:            { width: 40, height: 4, backgroundColor: '#E5E7EB', borderRadius: 2, alignSelf: 'center', marginTop: 12 },
  modalHeader:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: 20, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  modalOrderNum:     { fontSize: 20, fontWeight: '800', color: PRIMARY, fontFamily: 'monospace' },
  modalCustomer:     { fontSize: 14, color: '#6B7280', marginTop: 3, fontWeight: '600' },
  closeBtn:          { padding: 8, backgroundColor: '#F3F4F6', borderRadius: 20 },
  closeBtnText:      { fontSize: 14, color: '#374151', fontWeight: '700' },
  modalBody:         { flex: 1, padding: 20 },
  badgeRow:          { flexDirection: 'row', gap: 8, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' },
  section:           { backgroundColor: '#F9FAFB', borderRadius: 14, padding: 16, marginBottom: 16 },
  sectionTitle:      { fontSize: 11, fontWeight: '700', color: '#9CA3AF', letterSpacing: 0.5, marginBottom: 12 },
  itemRow:           { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  itemName:          { fontSize: 14, fontWeight: '600', color: '#111827' },
  itemSku:           { fontSize: 11, color: '#9CA3AF', marginTop: 2 },
  itemRight:         { alignItems: 'flex-end', marginLeft: 12 },
  itemQty:           { fontSize: 13, fontWeight: '700', color: '#374151' },
  itemPrice:         { fontSize: 12, color: '#6B7280', marginTop: 2 },
  totalRow:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 16, borderTopWidth: 2, borderTopColor: '#F3F4F6', marginBottom: 16 },
  totalLabel:        { fontSize: 16, fontWeight: '700', color: '#374151' },
  totalValue:        { fontSize: 20, fontWeight: '800', color: '#111827' },
  notesBox:          { backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 12, padding: 14, marginBottom: 14 },
  notesLabel:        { fontSize: 11, fontWeight: '700', color: '#92400E', textTransform: 'uppercase', marginBottom: 6 },
  notesText:         { fontSize: 13, color: '#374151' },
  dateText:          { fontSize: 12, color: '#9CA3AF', textAlign: 'center', marginTop: 8 },
  modalFooter:       { padding: 20, borderTopWidth: 1, borderTopColor: '#F3F4F6' },
  closeModalBtn:     { backgroundColor: '#111827', borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  closeModalBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});