import { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  TextInput, FlatList, Modal, ScrollView, ActivityIndicator,
  Alert, KeyboardAvoidingView, Platform, Animated, Easing,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  customerService, inventoryService, orderService,
  AddressSuggestion, AddressDetail,
} from '@/src/api/services';
import { Customer, Product, PaymentMethod } from '@/src/types';

const PRIMARY = '#3B82F6';
const SUCCESS = '#059669';
const VIOLET  = '#7C3AED';
const AMBER   = '#D97706';

const formatARS = (n: number) =>
  '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const PAYMENT_OPTIONS: { key: PaymentMethod; label: string; emoji: string; color: string; bg: string }[] = [
  { key: 'EFECTIVO',      label: 'Efectivo',      emoji: '💵', color: SUCCESS, bg: '#ECFDF5' },
  { key: 'CHEQUE',        label: 'Cheque',        emoji: '📝', color: VIOLET,  bg: '#F5F3FF' },
  { key: 'TRANSFERENCIA', label: 'Transferencia', emoji: '🏦', color: PRIMARY, bg: '#EFF6FF' },
];

// ─── B.Caramelo ────────────────────────────────────────────────
const BOLSA_WEIGHTS = ['4kg', '8kg', '16kg'];
const isBolsaWeight = (w?: string) =>
  !!w && BOLSA_WEIGHTS.some(bw => w.toLowerCase().replace(/\s/g, '').includes(bw));
// ──────────────────────────────────────────────────────────────

interface CartItem {
  product_id:     string;
  product_name:   string;
  sku:            string;
  weight?:        string;
  quantity:       number;
  unit_price:     number;
  stock:          number;
  bolsa_caramelo: boolean | null; // null = no aplica, true/false = elegido
}

interface NewCustomerForm {
  name: string; phone: string; email: string;
  address: string; city: string; province: string; postal_code: string; notes: string;
  latitude?: number; longitude?: number; formatted_address?: string;
}

// ─── AddressAutocomplete ────────────────────────────────────
function AddressAutocomplete({ value, onChange, onSelect }: {
  value: string;
  onChange: (v: string) => void;
  onSelect: (detail: AddressDetail) => void;
}) {
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [loadingAC,   setLoadingAC]   = useState(false);
  const [error,       setError]       = useState('');
  const [showList,    setShowList]    = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleChange = (text: string) => {
    onChange(text);
    setError('');
    if (timer.current) clearTimeout(timer.current);
    if (text.length < 3) { setSuggestions([]); setShowList(false); return; }
    timer.current = setTimeout(async () => {
      setLoadingAC(true);
      try {
        const res = await customerService.autocompleteAddress(text);
        const list = (res as any)?.suggestions ?? (res.data as any)?.suggestions ?? [];
        setSuggestions(list);
        setShowList(list.length > 0);
      } catch { setSuggestions([]); }
      finally { setLoadingAC(false); }
    }, 350);
  };

  const handleSelect = async (sug: AddressSuggestion) => {
    setShowList(false); setSuggestions([]);
    setLoadingAC(true);
    try {
      const coords = sug.coordinates ? sug.coordinates.join(',') : undefined;
      const res    = await customerService.getAddressDetails(sug.place_id, coords);
      const detail: AddressDetail = (res as any)?.address ?? (res.data as any)?.address;
      if (!detail?.street_number) { setError('La dirección no tiene numeración válida'); return; }
      onChange(detail.formatted_address);
      onSelect(detail);
    } catch { setError('Error al obtener detalles de la dirección'); }
    finally { setLoadingAC(false); }
  };

  return (
    <View>
      <View style={ac.row}>
        <Text style={ac.pin}>📍</Text>
        <TextInput
          style={[ac.input, error ? { borderColor: '#DC2626' } : null]}
          value={value} onChangeText={handleChange}
          placeholder="Ej: Av. Corrientes 1234, CABA"
          placeholderTextColor="#9CA3AF" autoCapitalize="none" autoCorrect={false}
        />
        {loadingAC && <ActivityIndicator size="small" color={PRIMARY} style={{ marginRight: 10 }} />}
        {value.length > 0 && !loadingAC && (
          <TouchableOpacity onPress={() => { onChange(''); setSuggestions([]); setShowList(false); setError(''); }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={ac.clear}>✕</Text>
          </TouchableOpacity>
        )}
      </View>
      {error ? <View style={ac.errorBox}><Text style={ac.errorText}>⚠️ {error}</Text></View> : null}
      {showList && suggestions.length > 0 && (
        <View style={ac.dropdown}>
          <View style={ac.dropdownHeader}>
            <Text style={ac.dropdownHeaderText}>📍 {suggestions.length} direcciones encontradas</Text>
          </View>
          {suggestions.map((s, i) => (
            <TouchableOpacity key={`${s.place_id}-${i}`} style={ac.suggestionRow} onPress={() => handleSelect(s)}>
              <View style={ac.suggestionPin}><Text style={{ fontSize: 16 }}>📌</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={ac.suggestionMain}>{s.main_text}</Text>
                <Text style={ac.suggestionSub} numberOfLines={1}>{s.secondary_text}</Text>
                <Text style={ac.suggestionProvider}>{s.provider === 'google' ? '🗺️ Google Maps' : '🌍 OpenStreetMap'}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

const ac = StyleSheet.create({
  row:              { flexDirection: 'row', alignItems: 'center', borderWidth: 2, borderColor: '#E5E7EB', borderRadius: 12, backgroundColor: '#F9FAFB', paddingLeft: 10 },
  pin:              { fontSize: 16, marginRight: 6 },
  input:            { flex: 1, fontSize: 14, color: '#111827', paddingVertical: 12, paddingRight: 8 },
  clear:            { fontSize: 13, color: '#9CA3AF', paddingRight: 12, fontWeight: '700' },
  errorBox:         { marginTop: 6, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FCA5A5', borderRadius: 10, padding: 10 },
  errorText:        { fontSize: 12, color: '#DC2626', fontWeight: '600' },
  dropdown:         { marginTop: 4, backgroundColor: '#fff', borderWidth: 2, borderColor: '#E5E7EB', borderRadius: 12, overflow: 'hidden', zIndex: 99, elevation: 10 },
  dropdownHeader:   { backgroundColor: '#F0FDF4', borderBottomWidth: 1, borderBottomColor: '#D1FAE5', paddingHorizontal: 14, paddingVertical: 10 },
  dropdownHeaderText:{ fontSize: 12, fontWeight: '700', color: '#065F46' },
  suggestionRow:    { flexDirection: 'row', alignItems: 'flex-start', padding: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6', gap: 10 },
  suggestionPin:    { width: 36, height: 36, borderRadius: 8, backgroundColor: '#DCFCE7', justifyContent: 'center', alignItems: 'center' },
  suggestionMain:   { fontSize: 14, fontWeight: '600', color: '#111827' },
  suggestionSub:    { fontSize: 12, color: '#6B7280', marginTop: 1 },
  suggestionProvider:{ fontSize: 11, color: SUCCESS, marginTop: 2 },
});

// ─── CartItemRow con B.Caramelo ───────────────────────────────
function CartItemRow({ item, onUpdate, onSetDirect, onRemove, onSetBolsa }: {
  item: CartItem;
  onUpdate:     (id: string, delta: number) => void;
  onSetDirect:  (id: string, value: number) => void;
  onRemove:     (id: string) => void;
  onSetBolsa:   (id: string, value: boolean) => void;
}) {
  const [inputVal, setInputVal] = useState(String(item.quantity));
  const [focused,  setFocused]  = useState(false);
  const needsBolsa = isBolsaWeight(item.weight);

  useEffect(() => {
    if (!focused) setInputVal(String(item.quantity));
  }, [item.quantity, focused]);

  const handleBlur = () => {
    setFocused(false);
    const parsed = parseInt(inputVal, 10);
    if (isNaN(parsed) || parsed <= 0) setInputVal(String(item.quantity));
    else onSetDirect(item.product_id, parsed);
  };

  const stockPct   = item.stock > 0 ? item.quantity / item.stock : 0;
  const stockColor = stockPct >= 1 ? '#EF4444' : stockPct >= 0.7 ? '#F59E0B' : '#10B981';
  // Card resaltada si bolsa pendiente
  const pendingBolsa = needsBolsa && item.bolsa_caramelo === null;

  return (
    <View style={[ci.card, pendingBolsa && ci.cardPending]}>
      {/* Fila superior: nombre + eliminar */}
      <View style={ci.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={ci.name} numberOfLines={1}>{item.product_name}</Text>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
            <Text style={ci.sku}>{item.sku} · {formatARS(item.unit_price)} c/u</Text>
            {item.weight && (
              <View style={ci.weightBadge}>
                <Text style={ci.weightText}>{item.weight}</Text>
              </View>
            )}
          </View>
        </View>
        <TouchableOpacity style={ci.removeBtn} onPress={() => onRemove(item.product_id)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Text style={ci.removeBtnText}>✕</Text>
        </TouchableOpacity>
      </View>

      {/* Fila inferior: controles + subtotal */}
      <View style={ci.bottomRow}>
        <View style={ci.qtyControls}>
          <TouchableOpacity
            style={[ci.qtyBtn, item.quantity <= 1 && ci.qtyBtnDisabled]}
            onPress={() => onUpdate(item.product_id, -1)} activeOpacity={0.7}>
            <Text style={ci.qtyBtnText}>−</Text>
          </TouchableOpacity>
          <TextInput
            style={[ci.qtyInput, focused && ci.qtyInputFocused]}
            value={inputVal}
            onChangeText={t => setInputVal(t.replace(/[^0-9]/g, ''))}
            onFocus={() => { setFocused(true); setInputVal(''); }}
            onBlur={handleBlur}
            keyboardType="number-pad" selectTextOnFocus maxLength={4}
          />
          <TouchableOpacity
            style={[ci.qtyBtn, item.quantity >= item.stock && ci.qtyBtnDisabled]}
            onPress={() => onUpdate(item.product_id, +1)} activeOpacity={0.7}>
            <Text style={ci.qtyBtnText}>＋</Text>
          </TouchableOpacity>
          <Text style={[ci.stockLabel, { color: stockColor }]}>/ {item.stock} u.</Text>
        </View>
        <View style={ci.subtotalBox}>
          <Text style={ci.subtotalLabel}>Subtotal</Text>
          <Text style={ci.subtotalValue}>{formatARS(item.quantity * item.unit_price)}</Text>
        </View>
      </View>

      {/* ── Bolsa Caramelo toggle (solo 4kg/8kg/16kg) ── */}
      {needsBolsa && (
        <View style={ci.bolsaRow}>
          <Text style={ci.bolsaLabel}>🍬 Bolsa Caramelo</Text>
          <View style={ci.bolsaBtns}>
            <TouchableOpacity
              style={[ci.bolsaBtn, item.bolsa_caramelo === true && ci.bolsaBtnYes]}
              onPress={() => onSetBolsa(item.product_id, true)}>
              <Text style={[ci.bolsaBtnText, item.bolsa_caramelo === true && ci.bolsaBtnTextActive]}>Sí</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[ci.bolsaBtn, item.bolsa_caramelo === false && ci.bolsaBtnNo]}
              onPress={() => onSetBolsa(item.product_id, false)}>
              <Text style={[ci.bolsaBtnText, item.bolsa_caramelo === false && ci.bolsaBtnTextActive]}>No</Text>
            </TouchableOpacity>
          </View>
          {item.bolsa_caramelo === null && (
            <Text style={ci.bolsaPending}>⚠️ Requerido</Text>
          )}
        </View>
      )}
    </View>
  );
}

const ci = StyleSheet.create({
  card:            { backgroundColor: '#fff', borderRadius: 14, padding: 14, borderWidth: 1.5, borderColor: '#E5E7EB',
                     shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1 },
  cardPending:     { borderColor: '#FCD34D', backgroundColor: '#FFFBEB' },
  topRow:          { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  name:            { fontSize: 14, fontWeight: '700', color: '#111827' },
  sku:             { fontSize: 12, color: '#9CA3AF', marginTop: 2 },
  weightBadge:     { backgroundColor: '#F3F4F6', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  weightText:      { fontSize: 10, color: '#6B7280', fontWeight: '600' },
  removeBtn:       { padding: 4, backgroundColor: '#FEF2F2', borderRadius: 8, marginLeft: 8 },
  removeBtnText:   { fontSize: 12, color: '#EF4444', fontWeight: '700' },
  bottomRow:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  qtyControls:     { flexDirection: 'row', alignItems: 'center', gap: 6 },
  qtyBtn:          { width: 40, height: 44, borderRadius: 10, backgroundColor: '#EFF6FF',
                     justifyContent: 'center', alignItems: 'center', borderWidth: 1.5, borderColor: '#BFDBFE' },
  qtyBtnDisabled:  { backgroundColor: '#F3F4F6', borderColor: '#E5E7EB', opacity: 0.5 },
  qtyBtnText:      { fontSize: 20, fontWeight: '700', color: PRIMARY, lineHeight: 24 },
  qtyInput:        { width: 68, height: 44, borderRadius: 10, borderWidth: 1.5, borderColor: '#D1D5DB',
                     textAlign: 'center', fontSize: 20, fontWeight: '800', color: '#111827', backgroundColor: '#F9FAFB' },
  qtyInputFocused: { borderColor: PRIMARY, backgroundColor: '#EFF6FF', borderWidth: 2 },
  stockLabel:      { fontSize: 12, fontWeight: '600' },
  subtotalBox:     { alignItems: 'flex-end' },
  subtotalLabel:   { fontSize: 11, color: '#9CA3AF' },
  subtotalValue:   { fontSize: 16, fontWeight: '800', color: '#111827' },
  // Bolsa Caramelo
  bolsaRow:        { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingTop: 10,
                     borderTopWidth: 1, borderTopColor: '#FDE68A', gap: 8, flexWrap: 'wrap' },
  bolsaLabel:      { fontSize: 12, fontWeight: '700', color: '#92400E', flex: 1 },
  bolsaBtns:       { flexDirection: 'row', gap: 6 },
  bolsaBtn:        { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 20, borderWidth: 2,
                     borderColor: '#E5E7EB', backgroundColor: '#F9FAFB' },
  bolsaBtnYes:     { borderColor: '#F59E0B', backgroundColor: '#FEF3C7' },
  bolsaBtnNo:      { borderColor: '#6B7280', backgroundColor: '#F3F4F6' },
  bolsaBtnText:    { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  bolsaBtnTextActive:{ color: '#111827', fontWeight: '800' },
  bolsaPending:    { fontSize: 11, fontWeight: '700', color: '#DC2626' },
});

// ─── CustomerModal ────────────────────────────────────────────
function CustomerModal({ visible, onClose, onSelect, onNewCustomer }: {
  visible: boolean; onClose: () => void;
  onSelect: (c: Customer) => void; onNewCustomer: () => void;
}) {
  const [search, setSearch]         = useState('');
  const [allCustomers, setAll]      = useState<Customer[]>([]);
  const [loading, setLoading]       = useState(false);

  useEffect(() => {
    if (!visible) return;
    setLoading(true);
    customerService.getCustomers({ limit: 500 })
      .then(res => { const list = (res as any)?.customers ?? (res.data as any)?.customers ?? []; setAll(list); })
      .catch(() => setAll([]))
      .finally(() => setLoading(false));
  }, [visible]);

  const filtered = search.trim()
    ? allCustomers.filter(c => {
        const q = search.toLowerCase();
        return c.name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q) || c.phone?.includes(q);
      })
    : allCustomers;

  const handleClose = () => { setSearch(''); onClose(); };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <View style={cm.container}>
        <View style={cm.header}>
          <View style={cm.handle} />
          <View style={cm.headerTop}>
            <View>
              <Text style={cm.headerTitle}>Seleccionar Cliente</Text>
              <Text style={cm.headerSub}>{loading ? 'Cargando...' : `${allCustomers.length} clientes`}</Text>
            </View>
            <TouchableOpacity onPress={handleClose} style={cm.headerClose}>
              <Text style={cm.headerCloseText}>✕</Text>
            </TouchableOpacity>
          </View>
          <View style={cm.headerSearch}>
            <View style={cm.searchRow}>
              <Text style={{ fontSize: 15, marginRight: 6 }}>🔍</Text>
              <TextInput style={cm.searchInput} value={search} onChangeText={setSearch}
                placeholder="Buscar cliente..." placeholderTextColor="rgba(255,255,255,0.5)"
                autoCapitalize="none" autoCorrect={false} />
              {loading ? <ActivityIndicator size="small" color="rgba(255,255,255,0.8)" />
                : search.length > 0 && (
                  <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '700' }}>✕</Text>
                  </TouchableOpacity>
                )}
            </View>
            <TouchableOpacity style={cm.newBtn} onPress={() => { handleClose(); onNewCustomer(); }}>
              <Text style={cm.newBtnText}>＋ Nuevo</Text>
            </TouchableOpacity>
          </View>
        </View>
        {loading ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator size="large" color={PRIMARY} />
          </View>
        ) : (
          <FlatList data={filtered} keyExtractor={i => i.id} keyboardShouldPersistTaps="handled"
            contentContainerStyle={filtered.length === 0 ? { flex: 1 } : cm.listContainer}
            ListEmptyComponent={
              <View style={cm.emptyBox}>
                <Text style={{ fontSize: 36 }}>👥</Text>
                <Text style={cm.emptyText}>{search ? 'Sin resultados' : 'No hay clientes'}</Text>
                {search.length > 0 && (
                  <TouchableOpacity style={cm.createFromEmptyBtn} onPress={() => { handleClose(); onNewCustomer(); }}>
                    <Text style={cm.createFromEmptyText}>Crear Nuevo Cliente</Text>
                  </TouchableOpacity>
                )}
              </View>
            }
            renderItem={({ item: c }) => (
              <TouchableOpacity style={cm.resultCard} onPress={() => { onSelect(c); handleClose(); }}>
                <View style={cm.resultAvatar}>
                  <Text style={cm.resultAvatarText}>{c.name.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={cm.resultName}>{c.name}</Text>
                  {c.email && <Text style={cm.resultSub}>✉️ {c.email}</Text>}
                  {c.phone && <Text style={cm.resultSub}>📱 {c.phone}</Text>}
                </View>
                <Text style={cm.resultArrow}>›</Text>
              </TouchableOpacity>
            )}
          />
        )}
      </View>
    </Modal>
  );
}

const cm = StyleSheet.create({
  container:          { flex: 1, backgroundColor: '#F9FAFB' },
  handle:             { width: 40, height: 4, backgroundColor: 'rgba(255,255,255,0.4)', borderRadius: 2, alignSelf: 'center', marginTop: 12 },
  header:             { backgroundColor: PRIMARY, paddingBottom: 20, paddingHorizontal: 20 },
  headerTop:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: 10, marginBottom: 16 },
  headerTitle:        { fontSize: 20, fontWeight: '800', color: '#fff' },
  headerSub:          { fontSize: 12, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  headerClose:        { padding: 6, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 20 },
  headerCloseText:    { color: '#fff', fontSize: 14, fontWeight: '700' },
  headerSearch:       { flexDirection: 'row', gap: 10 },
  searchRow:          { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 12, paddingHorizontal: 12, height: 44 },
  searchInput:        { flex: 1, color: '#fff', fontSize: 14 },
  newBtn:             { backgroundColor: '#fff', paddingHorizontal: 16, borderRadius: 12, justifyContent: 'center' },
  newBtnText:         { color: PRIMARY, fontWeight: '800', fontSize: 13 },
  emptyBox:           { alignItems: 'center', paddingTop: 60, gap: 10 },
  emptyText:          { fontSize: 15, color: '#9CA3AF', fontWeight: '600' },
  createFromEmptyBtn: { marginTop: 8, backgroundColor: PRIMARY, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 },
  createFromEmptyText:{ color: '#fff', fontWeight: '700' },
  listContainer:      { padding: 16, gap: 8 },
  resultCard:         { backgroundColor: '#fff', borderRadius: 14, padding: 14, borderWidth: 2, borderColor: '#E5E7EB', flexDirection: 'row', alignItems: 'center', gap: 12 },
  resultAvatar:       { width: 42, height: 42, borderRadius: 21, backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center' },
  resultAvatarText:   { fontSize: 17, fontWeight: '800', color: PRIMARY },
  resultName:         { fontSize: 15, fontWeight: '700', color: '#111827' },
  resultSub:          { fontSize: 12, color: '#6B7280', marginTop: 2 },
  resultArrow:        { fontSize: 22, color: '#D1D5DB' },
});

// ─── CreateCustomerModal ──────────────────────────────────────
function CreateCustomerModal({ visible, onClose, onCreate }: {
  visible: boolean; onClose: () => void; onCreate: (c: Customer) => void;
}) {
  const emptyForm = (): NewCustomerForm => ({
    name:'', phone:'', email:'', address:'', city:'', province:'', postal_code:'', notes:'',
  });
  const [form,    setForm]    = useState<NewCustomerForm>(emptyForm());
  const [errors,  setErrors]  = useState<Partial<NewCustomerForm>>({});
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const e: Partial<NewCustomerForm> = {};
    if (!form.name.trim()) e.name = 'El nombre es requerido';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'Email inválido';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleCreate = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const res     = await customerService.createCustomer(form);
      const created = (res as any)?.customer ?? (res as any)?.data?.customer ?? res;
      onCreate(created);
      setForm(emptyForm()); setErrors({}); onClose();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.error ?? 'Error al crear el cliente');
    } finally { setLoading(false); }
  };

  const handleClose = () => { setForm(emptyForm()); setErrors({}); onClose(); };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={ccm.container}>
          <View style={ccm.header}>
            <View style={ccm.handle} />
            <View style={ccm.headerTop}>
              <View>
                <Text style={ccm.headerTitle}>➕  Nuevo Cliente</Text>
                <Text style={ccm.headerSub}>Completá los datos del cliente</Text>
              </View>
              <TouchableOpacity onPress={handleClose} style={ccm.headerClose}>
                <Text style={ccm.headerCloseText}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>
          <ScrollView style={{ flex: 1, padding: 20 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={ccm.field}>
              <Text style={ccm.label}>NOMBRE <Text style={{ color: '#DC2626' }}>*</Text></Text>
              <TextInput style={[ccm.input, errors.name && ccm.inputError]} value={form.name}
                onChangeText={v => setForm({ ...form, name: v })} placeholder="Nombre completo" placeholderTextColor="#9CA3AF" />
              {errors.name && <Text style={ccm.errorText}>{errors.name}</Text>}
            </View>
            <View style={ccm.row2}>
              <View style={[ccm.field, { flex: 1 }]}>
                <Text style={ccm.label}>TELÉFONO</Text>
                <TextInput style={ccm.input} value={form.phone} onChangeText={v => setForm({ ...form, phone: v })}
                  placeholder="1234567890" placeholderTextColor="#9CA3AF" keyboardType="phone-pad" />
              </View>
              <View style={[ccm.field, { flex: 1 }]}>
                <Text style={ccm.label}>EMAIL</Text>
                <TextInput style={[ccm.input, errors.email && ccm.inputError]} value={form.email}
                  onChangeText={v => setForm({ ...form, email: v })} placeholder="cliente@mail.com"
                  placeholderTextColor="#9CA3AF" keyboardType="email-address" autoCapitalize="none" />
                {errors.email && <Text style={ccm.errorText}>{errors.email}</Text>}
              </View>
            </View>
            <View style={ccm.field}>
              <Text style={ccm.label}>DIRECCIÓN</Text>
              <AddressAutocomplete value={form.address} onChange={v => setForm({ ...form, address: v })}
                onSelect={d => setForm({ ...form, address: d.formatted_address, city: d.city,
                  province: d.province, postal_code: d.postal_code,
                  latitude: d.latitude, longitude: d.longitude, formatted_address: d.formatted_address })} />
            </View>
            <View style={ccm.row3}>
              {([['CIUDAD','city',form.city],['PROVINCIA','province',form.province],['C. POSTAL','postal_code',form.postal_code]] as const).map(([lbl,key,val]) => (
                <View key={key} style={[ccm.field, { flex: 1 }]}>
                  <Text style={ccm.label}>{lbl}</Text>
                  <TextInput style={[ccm.input, ccm.inputReadonly]} value={val} editable={false} placeholder="Auto" placeholderTextColor="#D1D5DB" />
                </View>
              ))}
            </View>
            <View style={[ccm.field, { marginBottom: 32 }]}>
              <Text style={ccm.label}>NOTAS</Text>
              <TextInput style={[ccm.input, { height: 80, textAlignVertical: 'top' }]} value={form.notes}
                onChangeText={v => setForm({ ...form, notes: v })} placeholder="Notas adicionales..."
                placeholderTextColor="#9CA3AF" multiline />
            </View>
            <View style={ccm.btnRow}>
              <TouchableOpacity style={ccm.cancelBtn} onPress={handleClose}>
                <Text style={ccm.cancelBtnText}>Volver</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[ccm.createBtn, loading && { opacity: 0.6 }]} onPress={handleCreate} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={ccm.createBtnText}>✓  Crear y Seleccionar</Text>}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const ccm = StyleSheet.create({
  container:      { flex: 1, backgroundColor: '#fff' },
  handle:         { width: 40, height: 4, backgroundColor: 'rgba(255,255,255,0.4)', borderRadius: 2, alignSelf: 'center', marginTop: 12 },
  header:         { backgroundColor: SUCCESS, paddingHorizontal: 20, paddingBottom: 20 },
  headerTop:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: 10 },
  headerTitle:    { fontSize: 20, fontWeight: '800', color: '#fff' },
  headerSub:      { fontSize: 12, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  headerClose:    { padding: 6, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 20 },
  headerCloseText:{ color: '#fff', fontSize: 14, fontWeight: '700' },
  field:          { marginBottom: 14 },
  row2:           { flexDirection: 'row', gap: 10 },
  row3:           { flexDirection: 'row', gap: 8 },
  label:          { fontSize: 11, fontWeight: '700', color: '#6B7280', letterSpacing: 0.5, marginBottom: 6 },
  input:          { borderWidth: 2, borderColor: '#E5E7EB', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, color: '#111827', backgroundColor: '#F9FAFB' },
  inputError:     { borderColor: '#DC2626' },
  inputReadonly:  { backgroundColor: '#F3F4F6', color: '#9CA3AF' },
  errorText:      { fontSize: 12, color: '#DC2626', marginTop: 4 },
  btnRow:         { flexDirection: 'row', gap: 12, marginBottom: 40 },
  cancelBtn:      { flex: 1, backgroundColor: '#F3F4F6', borderRadius: 13, paddingVertical: 14, alignItems: 'center' },
  cancelBtnText:  { color: '#374151', fontWeight: '700', fontSize: 15 },
  createBtn:      { flex: 2, backgroundColor: SUCCESS, borderRadius: 13, paddingVertical: 14, alignItems: 'center' },
  createBtnText:  { color: '#fff', fontWeight: '800', fontSize: 15 },
});

// ─── ProductCatalogModal con badge 🍬 en elegibles ────────────
const CUSTOMER_TYPE_LABELS: Record<string, string> = {
  DISTRIBUIDOR: '🏢 Distribuidor', PETSHOP: '🐾 Pet-Shop', TIENDA: '🏪 Tienda',
};
const priceField = (type: string) =>
  type === 'DISTRIBUIDOR' ? 'price_distributor' : type === 'PETSHOP' ? 'price_petshop' : 'price_retail';

function ProductCatalogModal({ visible, onClose, cartIds, onAdd, customerType }: {
  visible: boolean; onClose: () => void;
  cartIds: Set<string>; onAdd: (p: Product) => void; customerType: string;
}) {
  const [search, setSearch]       = useState('');
  const [allProducts, setAll]     = useState<Product[]>([]);
  const [loading, setLoading]     = useState(false);

  useEffect(() => {
    if (!visible) return;
    setLoading(true);
    inventoryService.getProducts({ limit: 1000 })
      .then(res => { const list = (res as any)?.products ?? (res.data as any)?.products ?? []; setAll(list.filter((p: any) => p.active !== false)); })
      .catch(() => setAll([]))
      .finally(() => setLoading(false));
  }, [visible]);

  const filtered = search.trim()
    ? allProducts.filter(p => { const q = search.toLowerCase(); return p.name?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q); })
    : allProducts;

  const handleClose = () => { setSearch(''); onClose(); };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <View style={prod.container}>
        <View style={prod.header}>
          <View style={prod.handle} />
          <View style={prod.headerTop}>
            <View>
              <Text style={prod.headerTitle}>Catálogo</Text>
              <Text style={prod.headerSub}>
                Precio: <Text style={prod.headerSubBold}>{CUSTOMER_TYPE_LABELS[customerType]}</Text>
                {loading ? '' : `  ·  ${allProducts.length} productos`}
              </Text>
            </View>
            <TouchableOpacity onPress={handleClose} style={prod.headerClose}>
              <Text style={prod.headerCloseText}>✕</Text>
            </TouchableOpacity>
          </View>
          <View style={prod.searchRow}>
            <Text style={{ fontSize: 15, marginRight: 8 }}>🔍</Text>
            <TextInput style={prod.searchInput} value={search} onChangeText={setSearch}
              placeholder="Buscar por nombre o SKU..." placeholderTextColor="#9CA3AF"
              autoCapitalize="none" autoCorrect={false} />
            {loading ? <ActivityIndicator size="small" color={PRIMARY} />
              : search.length > 0 && (
                <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={{ color: '#9CA3AF', fontSize: 13, fontWeight: '700', paddingRight: 4 }}>✕</Text>
                </TouchableOpacity>
              )}
          </View>
        </View>
        {loading ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator size="large" color={PRIMARY} />
          </View>
        ) : (
          <FlatList data={filtered} keyExtractor={p => p.id} keyboardShouldPersistTaps="handled"
            contentContainerStyle={filtered.length === 0 ? { flex: 1 } : { padding: 16, gap: 10 }}
            ListEmptyComponent={
              <View style={prod.emptyBox}>
                <Text style={{ fontSize: 36 }}>📦</Text>
                <Text style={prod.emptyText}>{search ? 'Sin resultados' : 'Sin productos disponibles'}</Text>
              </View>
            }
            renderItem={({ item: p }) => {
              const inCart = cartIds.has(p.id);
              const stock  = (p as any).stock ?? 0;
              const price  = parseFloat((p as any)[priceField(customerType)] ?? p.price ?? 0);
              const pl     = (p as any).product_line;
              const wt     = (p as any).weight;
              const bolsaEligible = isBolsaWeight(wt);
              return (
                <TouchableOpacity
                  style={[prod.productCard, inCart && prod.productCardInCart]}
                  onPress={() => { onAdd(p); handleClose(); }} activeOpacity={0.7}>
                  <View style={prod.productTop}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text style={prod.productName}>{p.name}</Text>
                        {bolsaEligible && (
                          <View style={prod.bolsaBadge}>
                            <Text style={prod.bolsaBadgeText}>🍬</Text>
                          </View>
                        )}
                      </View>
                      <View style={{ flexDirection: 'row', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                        <Text style={prod.productSku}>{p.sku}</Text>
                        {pl && <View style={prod.productLineBadge}><Text style={prod.productLineText}>{pl}</Text></View>}
                        {wt && <View style={prod.productWeightBadge}><Text style={prod.productWeightText}>{wt}</Text></View>}
                      </View>
                    </View>
                    <View style={[prod.stockBadge, stock > 10 ? prod.stockOk : stock > 0 ? prod.stockLow : prod.stockOut]}>
                      <Text style={prod.stockText}>{stock}</Text>
                    </View>
                  </View>
                  <View style={prod.productBottom}>
                    <View>
                      <Text style={prod.productPrice}>{formatARS(price)}</Text>
                      <Text style={prod.productUnit}>por unidad</Text>
                    </View>
                    {inCart ? (
                      <View style={prod.inCartBadge}><Text style={prod.inCartText}>✓ En carrito</Text></View>
                    ) : (
                      <View style={prod.addBadge}><Text style={prod.addBadgeText}>＋ Agregar</Text></View>
                    )}
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        )}
      </View>
    </Modal>
  );
}

const prod = StyleSheet.create({
  container:          { flex: 1, backgroundColor: '#F9FAFB' },
  handle:             { width: 40, height: 4, backgroundColor: '#E5E7EB', borderRadius: 2, alignSelf: 'center', marginTop: 12 },
  header:             { backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#F3F4F6', paddingHorizontal: 20, paddingBottom: 16 },
  headerTop:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: 12 },
  headerTitle:        { fontSize: 18, fontWeight: '800', color: '#111827' },
  headerClose:        { padding: 6, backgroundColor: '#F3F4F6', borderRadius: 20 },
  headerCloseText:    { fontSize: 14, fontWeight: '700', color: '#374151' },
  searchRow:          { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F3F4F6', borderRadius: 12, paddingHorizontal: 12, height: 44 },
  searchInput:        { flex: 1, fontSize: 14, color: '#111827' },
  emptyBox:           { alignItems: 'center', paddingTop: 60, gap: 10 },
  emptyText:          { fontSize: 14, color: '#9CA3AF', fontWeight: '500' },
  productCard:        { backgroundColor: '#fff', borderRadius: 16, padding: 14, borderWidth: 2, borderColor: '#E5E7EB' },
  productCardInCart:  { borderColor: '#6EE7B7', backgroundColor: '#F0FDF4' },
  productTop:         { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  productName:        { fontSize: 14, fontWeight: '700', color: '#111827' },
  productSku:         { fontSize: 11, color: '#9CA3AF', marginTop: 2, fontFamily: 'monospace' },
  stockBadge:         { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
  stockOk:            { backgroundColor: '#DCFCE7' },
  stockLow:           { backgroundColor: '#FEF3C7' },
  stockOut:           { backgroundColor: '#FEE2E2' },
  stockText:          { fontSize: 12, fontWeight: '700', color: '#374151' },
  productBottom:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#F3F4F6', paddingTop: 10 },
  productPrice:       { fontSize: 18, fontWeight: '800', color: '#111827' },
  productUnit:        { fontSize: 10, color: '#9CA3AF' },
  inCartBadge:        { flexDirection: 'row', alignItems: 'center', backgroundColor: '#DCFCE7', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  inCartText:         { fontSize: 12, fontWeight: '700', color: SUCCESS },
  addBadge:           { backgroundColor: '#EFF6FF', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  addBadgeText:       { fontSize: 12, fontWeight: '700', color: PRIMARY },
  headerSub:          { fontSize: 12, color: '#6B7280', marginTop: 2 },
  headerSubBold:      { fontWeight: '700', color: PRIMARY },
  productLineBadge:   { backgroundColor: '#DBEAFE', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  productLineText:    { fontSize: 10, fontWeight: '700', color: '#1D4ED8' },
  productWeightBadge: { backgroundColor: '#F3F4F6', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  productWeightText:  { fontSize: 10, color: '#6B7280' },
  bolsaBadge:         { backgroundColor: '#FEF3C7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  bolsaBadgeText:     { fontSize: 11 },
});

// ─── ConfirmModal con resumen B.Caramelo ──────────────────────
function ConfirmModal({ visible, onClose, onConfirm, customer, cart, payment, loading,
  discountAmt, taxAmt, total, discountPct, submitProgress, submitStep }: {
  visible: boolean; onClose: () => void; onConfirm: () => void;
  customer: Customer; cart: CartItem[]; payment: PaymentMethod; loading: boolean;
  discountAmt: number; taxAmt: number; total: number; discountPct: string;
  submitProgress: Animated.Value; submitStep: string;
}) {
  const subtotal = cart.reduce((s, i) => s + i.quantity * i.unit_price, 0);
  const pm = PAYMENT_OPTIONS.find(p => p.key === payment)!;
  const bolsaItems = cart.filter(i => isBolsaWeight(i.weight));
  const conBolsa   = bolsaItems.filter(i => i.bolsa_caramelo === true).length;
  const sinBolsa   = bolsaItems.filter(i => i.bolsa_caramelo === false).length;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={conf.overlay} activeOpacity={1} onPress={onClose}>
        <View style={conf.sheet} onStartShouldSetResponder={() => true}>
          <View style={{ alignItems: 'center', marginBottom: 20 }}>
            <View style={conf.icon}><Text style={{ fontSize: 28 }}>✅</Text></View>
            <Text style={conf.title}>Confirmar Orden</Text>
            <Text style={conf.subtitle}>Revisá los datos antes de continuar</Text>
          </View>
          <View style={conf.summaryBox}>
            {[
              ['Cliente',   customer.name],
              ['Productos', `${cart.length}`],
              ['Unidades',  `${cart.reduce((s, i) => s + i.quantity, 0)}`],
            ].map(([k, v]) => (
              <View key={k} style={conf.summaryRow}>
                <Text style={conf.summaryKey}>{k}</Text>
                <Text style={conf.summaryVal}>{v}</Text>
              </View>
            ))}
            {/* B.Caramelo resumen */}
            {bolsaItems.length > 0 && (
              <View style={conf.summaryRow}>
                <Text style={conf.summaryKey}>🍬 Bolsa Caramelo</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {conBolsa > 0 && (
                    <View style={conf.bolsaYesBadge}>
                      <Text style={conf.bolsaYesText}>{conBolsa} Con</Text>
                    </View>
                  )}
                  {sinBolsa > 0 && (
                    <View style={conf.bolsaNoBadge}>
                      <Text style={conf.bolsaNoText}>{sinBolsa} Sin</Text>
                    </View>
                  )}
                </View>
              </View>
            )}
            <View style={conf.summaryRow}>
              <Text style={conf.summaryKey}>Subtotal</Text>
              <Text style={conf.summaryVal}>{formatARS(subtotal)}</Text>
            </View>
            {discountAmt > 0 && (
              <View style={conf.summaryRow}>
                <Text style={[conf.summaryKey, { color: VIOLET }]}>Descuento {discountPct}%</Text>
                <Text style={[conf.summaryVal, { color: VIOLET }]}>−{formatARS(discountAmt)}</Text>
              </View>
            )}
            {taxAmt > 0 && (
              <View style={conf.summaryRow}>
                <Text style={conf.summaryKey}>IVA 21%</Text>
                <Text style={conf.summaryVal}>+{formatARS(taxAmt)}</Text>
              </View>
            )}
            <View style={conf.summaryRow}>
              <Text style={conf.summaryKey}>Medio de Pago</Text>
              <View style={[conf.payBadge, { backgroundColor: pm.bg }]}>
                <Text style={{ fontSize: 12 }}>{pm.emoji}</Text>
                <Text style={[conf.payBadgeText, { color: pm.color }]}>{pm.label}</Text>
              </View>
            </View>
            <View style={[conf.summaryRow, conf.totalRow]}>
              <Text style={conf.totalLabel}>Total</Text>
              <Text style={conf.totalValue}>{formatARS(total)}</Text>
            </View>
          </View>
          {loading && (
            <View style={conf.progressWrap}>
              <View style={conf.progressBg}>
                <Animated.View style={[conf.progressFill, {
                  width: submitProgress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] })
                }]} />
              </View>
              <Text style={conf.progressLabel}>{submitStep}</Text>
            </View>
          )}
          <View style={conf.btnRow}>
            <TouchableOpacity style={[conf.cancelBtn, loading && { opacity: 0.4 }]} onPress={onClose} disabled={loading}>
              <Text style={conf.cancelText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[conf.confirmBtn, loading && { opacity: 0.75 }]} onPress={onConfirm} disabled={loading}>
              {loading
                ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <ActivityIndicator color="#fff" size="small" />
                    <Text style={conf.confirmText}>{submitStep || 'Procesando...'}</Text>
                  </View>
                : <Text style={conf.confirmText}>✓  Crear Orden</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const conf = StyleSheet.create({
  overlay:      { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet:        { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 28, paddingBottom: 40 },
  icon:         { width: 64, height: 64, borderRadius: 32, backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  title:        { fontSize: 20, fontWeight: '800', color: '#111827' },
  subtitle:     { fontSize: 13, color: '#9CA3AF', marginTop: 4 },
  summaryBox:   { backgroundColor: '#F9FAFB', borderRadius: 14, padding: 16, marginVertical: 20, gap: 10 },
  summaryRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryKey:   { fontSize: 14, color: '#6B7280' },
  summaryVal:   { fontSize: 14, fontWeight: '600', color: '#111827' },
  payBadge:     { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  payBadgeText: { fontSize: 12, fontWeight: '700' },
  totalRow:     { borderTopWidth: 1, borderTopColor: '#E5E7EB', paddingTop: 10, marginTop: 4 },
  totalLabel:   { fontSize: 15, fontWeight: '700', color: '#374151' },
  totalValue:   { fontSize: 20, fontWeight: '800', color: SUCCESS },
  btnRow:       { flexDirection: 'row', gap: 12 },
  cancelBtn:    { flex: 1, backgroundColor: '#F3F4F6', borderRadius: 13, paddingVertical: 14, alignItems: 'center' },
  cancelText:   { color: '#374151', fontWeight: '700', fontSize: 15 },
  confirmBtn:   { flex: 1, backgroundColor: PRIMARY, borderRadius: 13, paddingVertical: 14, alignItems: 'center' },
  confirmText:  { color: '#fff', fontWeight: '800', fontSize: 15 },
  progressWrap: { marginTop: 4, marginBottom: 4, gap: 6 },
  progressBg:   { height: 6, backgroundColor: '#DBEAFE', borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: 6, backgroundColor: PRIMARY, borderRadius: 3 },
  progressLabel:{ fontSize: 11, color: '#6B7280', textAlign: 'center', fontWeight: '500' },
  bolsaYesBadge:{ backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20 },
  bolsaYesText: { fontSize: 12, fontWeight: '700', color: '#92400E' },
  bolsaNoBadge: { backgroundColor: '#F3F4F6', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20 },
  bolsaNoText:  { fontSize: 12, fontWeight: '600', color: '#6B7280' },
});

// ─── Main Screen ──────────────────────────────────────────────
export default function NewOrderScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [customer,      setCustomer]      = useState<Customer | null>(null);
  const [cart,          setCart]          = useState<CartItem[]>([]);
  const [payment,       setPayment]       = useState<PaymentMethod>('EFECTIVO');
  const [notes,         setNotes]         = useState('');
  const [customerType,  setCustomerType]  = useState<'TIENDA' | 'PETSHOP' | 'DISTRIBUIDOR'>('TIENDA');
  const [applyDiscount, setApplyDiscount] = useState(false);
  const [discountPct,   setDiscountPct]   = useState('');
  const [includeTax,    setIncludeTax]    = useState(false);
  const [submitting,    setSubmitting]    = useState(false);
  const [success,       setSuccess]       = useState(false);
  const [createdOrder,  setCreatedOrder]  = useState<any>(null);
  const [redirecting,   setRedirecting]   = useState(false);
  const [submitStep,    setSubmitStep]    = useState('');
  const submitProgress = useState(new Animated.Value(0))[0];
  const scaleAnim    = useState(new Animated.Value(0))[0];
  const fadeAnim     = useState(new Animated.Value(0))[0];
  const slideAnim    = useState(new Animated.Value(40))[0];
  const checkAnim    = useState(new Animated.Value(0))[0];
  const progressAnim = useState(new Animated.Value(0))[0];

  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [showCreateModal,   setShowCreateModal]   = useState(false);
  const [showProductModal,  setShowProductModal]  = useState(false);
  const [showConfirmModal,  setShowConfirmModal]  = useState(false);

  const subtotal    = cart.reduce((s, i) => s + i.quantity * i.unit_price, 0);
  const discountAmt = applyDiscount && parseFloat(discountPct) > 0 ? subtotal * (parseFloat(discountPct) / 100) : 0;
  const afterDiscount = subtotal - discountAmt;
  const taxAmt      = includeTax ? afterDiscount * 0.21 : 0;
  const total       = afterDiscount + taxAmt;
  const cartIds     = new Set(cart.map(i => i.product_id));

  // Validación B.Caramelo: todos los ítems elegibles deben tener true/false
  const bolsaPending = cart.filter(i => isBolsaWeight(i.weight) && i.bolsa_caramelo === null).length;
  const isValid      = !!customer && cart.length > 0 && bolsaPending === 0;

  const priceForType = (p: Product) => {
    const field = customerType === 'DISTRIBUIDOR' ? 'price_distributor'
                : customerType === 'PETSHOP'      ? 'price_petshop' : 'price_retail';
    return parseFloat((p as any)[field] ?? p.price ?? 0);
  };

  const addProduct = (p: Product) => {
    const wt    = (p as any).weight as string | undefined;
    const needs = isBolsaWeight(wt);
    const existing = cart.find(i => i.product_id === p.id);
    if (existing) {
      setCart(cart.map(i => i.product_id === p.id ? { ...i, quantity: i.quantity + 1 } : i));
    } else {
      setCart([...cart, {
        product_id: p.id, product_name: p.name, sku: p.sku, weight: wt,
        quantity: 1, unit_price: priceForType(p), stock: (p as any).stock ?? 999,
        bolsa_caramelo: needs ? null : false,   // null = pendiente elección; false = no aplica
      }]);
    }
  };

  const updateQty = (id: string, delta: number) => {
    const item = cart.find(i => i.product_id === id);
    if (!item) return;
    const newQty = item.quantity + delta;
    if (newQty <= 0) setCart(prev => prev.filter(i => i.product_id !== id));
    else if (newQty > item.stock) Alert.alert('Stock insuficiente', `Disponible: ${item.stock} u.`);
    else setCart(prev => prev.map(i => i.product_id === id ? { ...i, quantity: newQty } : i));
  };

  const setQtyDirect = (id: string, value: number) => {
    const item = cart.find(i => i.product_id === id);
    if (!item) return;
    if (value <= 0) setCart(prev => prev.filter(i => i.product_id !== id));
    else if (value > item.stock) {
      Alert.alert('Stock insuficiente', `Disponible: ${item.stock} u.`);
      setCart(prev => prev.map(i => i.product_id === id ? { ...i, quantity: item.stock } : i));
    } else setCart(prev => prev.map(i => i.product_id === id ? { ...i, quantity: value } : i));
  };

  const setBolsa = (id: string, value: boolean) =>
    setCart(prev => prev.map(i => i.product_id === id ? { ...i, bolsa_caramelo: value } : i));

  const animateSubmitProgress = (toValue: number, duration: number) =>
    new Promise<void>(resolve => {
      Animated.timing(submitProgress, { toValue, duration, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(() => resolve());
    });

  const handleSubmit = async () => {
    if (!customer || cart.length === 0) return;
    setSubmitting(true);
    submitProgress.setValue(0);
    try {
      setSubmitStep('Verificando stock...');
      await animateSubmitProgress(0.35, 600);
      const payload = {
        customer_id:         customer.id,
        items: cart.map(i => ({
          product_id:     i.product_id,
          quantity:       i.quantity,
          unit_price:     i.unit_price,
          bolsa_caramelo: isBolsaWeight(i.weight) ? (i.bolsa_caramelo === true ? 1 : 0) : null,
        })),
        subtotal, discount: discountAmt, tax: taxAmt, shipping: 0, total,
        include_tax: includeTax, apply_discount: applyDiscount,
        discount_percentage: parseFloat(discountPct) || 0,
        payment_method: payment, notes: notes.trim() || null,
      };
      setSubmitStep('Creando orden...');
      await animateSubmitProgress(0.75, 400);
      const res   = await orderService.createOrder(payload as any);
      const order = (res as any)?.order ?? (res as any)?.data?.order ?? res;
      setSubmitStep('¡Listo!');
      await animateSubmitProgress(1, 300);
      setCreatedOrder(order);
      setSuccess(true);
      setShowConfirmModal(false);
      Animated.sequence([
        Animated.spring(scaleAnim, { toValue: 1, tension: 60, friction: 6, useNativeDriver: true }),
        Animated.timing(checkAnim, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]).start();
      Animated.parallel([
        Animated.timing(fadeAnim,  { toValue: 1, duration: 500, delay: 400, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: 0, duration: 500, delay: 400, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]).start();
      Animated.timing(progressAnim, { toValue: 1, duration: 2500, delay: 600, easing: Easing.linear, useNativeDriver: false })
        .start(({ finished }) => {
          if (finished) {
            setRedirecting(true);
            setCustomer(null); setCart([]); setPayment('EFECTIVO');
            setNotes(''); setDiscountPct(''); setApplyDiscount(false); setIncludeTax(false);
            setSuccess(false); setCreatedOrder(null); setRedirecting(false);
            scaleAnim.setValue(0); fadeAnim.setValue(0); slideAnim.setValue(40);
            checkAnim.setValue(0); progressAnim.setValue(0);
            router.replace('/(tabs)/orders');
          }
        });
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.error ?? 'Error al crear la orden');
    } finally { setSubmitting(false); }
  };

  // ── Success screen ─────────────────────────────────────────
  if (success) {
    const pm = PAYMENT_OPTIONS.find(p => p.key === payment)!;
    return (
      <SafeAreaView style={suc.container}>
        <View style={suc.inner}>
          <Animated.View style={[suc.circle, { transform: [{ scale: scaleAnim }] }]}>
            <Animated.Text style={[suc.checkIcon, { opacity: checkAnim, transform: [{ scale: checkAnim }] }]}>✓</Animated.Text>
          </Animated.View>
          <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }], alignItems: 'center' }}>
            <Text style={suc.title}>¡Orden creada!</Text>
            {createdOrder?.order_number && (
              <View style={suc.orderNumBadge}><Text style={suc.orderNum}>{createdOrder.order_number}</Text></View>
            )}
            <View style={suc.summaryCard}>
              <View style={suc.summaryRow}><Text style={suc.summaryKey}>Cliente</Text><Text style={suc.summaryVal} numberOfLines={1}>{customer?.name}</Text></View>
              <View style={suc.summaryRow}><Text style={suc.summaryKey}>Total</Text><Text style={[suc.summaryVal, { color: SUCCESS, fontSize: 17 }]}>{formatARS(total)}</Text></View>
              {discountAmt > 0 && <View style={suc.summaryRow}><Text style={suc.summaryKey}>Descuento</Text><Text style={[suc.summaryVal, { color: VIOLET }]}>−{formatARS(discountAmt)}</Text></View>}
              <View style={suc.summaryRow}>
                <Text style={suc.summaryKey}>Pago</Text>
                <View style={[suc.pmBadge, { backgroundColor: pm.bg }]}>
                  <Text style={{ fontSize: 12 }}>{pm.emoji}</Text>
                  <Text style={[suc.pmText, { color: pm.color }]}>{pm.label}</Text>
                </View>
              </View>
            </View>
            <View style={suc.progressContainer}>
              <View style={suc.progressBg}>
                <Animated.View style={[suc.progressFill, { width: progressAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
              </View>
              <Text style={suc.progressText}>{redirecting ? 'Redirigiendo...' : 'Volviendo a órdenes...'}</Text>
            </View>
            <TouchableOpacity style={suc.skipBtn} onPress={() => {
              progressAnim.stopAnimation();
              setCustomer(null); setCart([]); setPayment('EFECTIVO');
              setNotes(''); setDiscountPct(''); setApplyDiscount(false); setIncludeTax(false);
              setSuccess(false); setCreatedOrder(null);
              scaleAnim.setValue(0); fadeAnim.setValue(0); slideAnim.setValue(40); checkAnim.setValue(0); progressAnim.setValue(0);
              router.replace('/(tabs)/orders');
            }}>
              <Text style={suc.skipBtnText}>Ver mis órdenes →</Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container}>
      <View style={s.pageHeader}>
        <Text style={s.pageTitle}>Nueva Orden</Text>
        <View style={s.statusPills}>
          <View style={[s.pill, customer && s.pillDone]}>
            <Text style={[s.pillText, customer && s.pillTextDone]}>{customer ? '✓' : '○'} Cliente</Text>
          </View>
          <View style={s.pillLine} />
          <View style={[s.pill, cart.length > 0 && s.pillDone]}>
            <Text style={[s.pillText, cart.length > 0 && s.pillTextDone]}>{cart.length > 0 ? '✓' : '○'} Productos</Text>
          </View>
          {bolsaPending > 0 && (
            <View style={s.pillLine} />
          )}
          {bolsaPending > 0 && (
            <View style={[s.pill, s.pillPending]}>
              <Text style={s.pillTextPending}>🍬 {bolsaPending} pendiente{bolsaPending > 1 ? 's' : ''}</Text>
            </View>
          )}
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 14 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        {/* ① CLIENTE */}
        <View style={s.section}>
          <View style={s.sectionHeader}>
            <View style={[s.sectionIcon, customer && s.sectionIconDone]}>
              {customer ? <Text style={{ fontSize: 13 }}>✓</Text> : <Text style={{ fontSize: 13, color: '#9CA3AF' }}>👤</Text>}
            </View>
            <Text style={s.sectionTitle}>1. Seleccionar Cliente</Text>
          </View>
          {customer ? (
            <View style={s.customerCard}>
              <View style={{ flex: 1 }}>
                <Text style={s.customerCardName}>{customer.name}</Text>
                {customer.email && <Text style={s.customerCardSub}>✉️  {customer.email}</Text>}
                {customer.phone && <Text style={s.customerCardSub}>📱  {customer.phone}</Text>}
                {(customer as any).address && <Text style={s.customerCardSub} numberOfLines={1}>📍  {(customer as any).address}</Text>}
              </View>
              <TouchableOpacity onPress={() => setCustomer(null)} style={s.customerCardX}>
                <Text style={s.customerCardXText}>✕</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={s.emptyCustomer}>
              <Text style={{ fontSize: 36, marginBottom: 8 }}>👤</Text>
              <Text style={s.emptyCustomerText}>Sin cliente seleccionado</Text>
              <View style={s.customerBtns}>
                <TouchableOpacity style={s.selectBtn} onPress={() => setShowCustomerModal(true)}>
                  <Text style={s.selectBtnText}>👥  Seleccionar</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.newCustomerBtn} onPress={() => setShowCreateModal(true)}>
                  <Text style={s.newCustomerBtnText}>➕  Nuevo Cliente</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
          {customer && (
            <>
              <View style={s.typeRow}>
                <Text style={s.typeLabel}>TIPO DE CLIENTE</Text>
                <View style={s.typeBtns}>
                  {([{ key: 'DISTRIBUIDOR', emoji: '🏢', label: 'Distribuidor' }, { key: 'PETSHOP', emoji: '🐾', label: 'Pet-Shop' }, { key: 'TIENDA', emoji: '🏪', label: 'Tienda' }] as const).map(opt => (
                    <TouchableOpacity key={opt.key} style={[s.typeBtn, customerType === opt.key && s.typeBtnActive]} onPress={() => setCustomerType(opt.key)}>
                      <Text style={s.typeBtnEmoji}>{opt.emoji}</Text>
                      <Text style={[s.typeBtnText, customerType === opt.key && s.typeBtnTextActive]}>{opt.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              <TouchableOpacity style={s.changeBtn} onPress={() => setShowCustomerModal(true)}>
                <Text style={s.changeBtnText}>Cambiar Cliente</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* ② PRODUCTOS */}
        <View style={s.section}>
          <View style={s.sectionHeader}>
            <View style={[s.sectionIcon, cart.length > 0 && s.sectionIconDone]}>
              {cart.length > 0 ? <Text style={{ fontSize: 13 }}>✓</Text> : <Text style={{ fontSize: 13, color: '#9CA3AF' }}>📦</Text>}
            </View>
            <Text style={s.sectionTitle}>2. Productos {cart.length > 0 && <Text style={s.sectionCount}>({cart.length})</Text>}</Text>
            <TouchableOpacity style={[s.addProductBtn, !customer && { opacity: 0.4 }]} onPress={() => customer && setShowProductModal(true)}>
              <Text style={s.addProductBtnText}>＋ Agregar</Text>
            </TouchableOpacity>
          </View>
          {cart.length === 0 ? (
            <View style={s.emptyCart}>
              <Text style={{ fontSize: 32 }}>🛒</Text>
              <Text style={s.emptyCartText}>Sin productos agregados</Text>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {cart.map(item => (
                <CartItemRow key={item.product_id} item={item}
                  onUpdate={updateQty} onSetDirect={setQtyDirect}
                  onRemove={(id) => setCart(prev => prev.filter(i => i.product_id !== id))}
                  onSetBolsa={setBolsa}
                />
              ))}
              {bolsaPending > 0 && (
                <View style={s.bolsaAlert}>
                  <Text style={s.bolsaAlertText}>⚠️  {bolsaPending} producto{bolsaPending > 1 ? 's' : ''} requiere{bolsaPending === 1 ? '' : 'n'} elegir Bolsa Caramelo antes de continuar</Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* ③ INFO ADICIONAL */}
        <View style={s.section}>
          <View style={s.sectionHeader}>
            <Text style={{ fontSize: 15 }}>📝</Text>
            <Text style={s.sectionTitle}>3. Info Adicional <Text style={s.optional}>(opcional)</Text></Text>
          </View>
          {/* Descuento */}
          <View style={s.discountBox}>
            <TouchableOpacity style={s.checkRow} onPress={() => { setApplyDiscount(v => !v); if (applyDiscount) setDiscountPct(''); }} activeOpacity={0.7}>
              <View style={[s.checkbox, applyDiscount && s.checkboxOn]}>{applyDiscount && <Text style={s.checkmark}>✓</Text>}</View>
              <Text style={s.checkLabel}>Aplicar Descuento</Text>
            </TouchableOpacity>
            {applyDiscount && (
              <View style={s.discountInputRow}>
                <TextInput style={s.discountInput} value={discountPct}
                  onChangeText={v => { const n = parseFloat(v); if (v === '' || (!isNaN(n) && n >= 0 && n <= 100)) setDiscountPct(v); }}
                  placeholder="0" placeholderTextColor="#9CA3AF" keyboardType="decimal-pad" maxLength={5} />
                <Text style={s.discountPct}>%</Text>
                {discountAmt > 0 && <View style={s.discountResult}><Text style={s.discountResultText}>−{formatARS(discountAmt)}</Text></View>}
              </View>
            )}
          </View>
          {/* IVA */}
          <TouchableOpacity style={s.ivaRow} onPress={() => setIncludeTax(v => !v)} activeOpacity={0.7}>
            <View style={s.ivaLeft}>
              <View style={[s.checkbox, includeTax && s.checkboxOn]}>{includeTax && <Text style={s.checkmark}>✓</Text>}</View>
              <Text style={s.checkLabel}>IVA 21%</Text>
            </View>
            {includeTax && taxAmt > 0 && <Text style={s.ivaAmount}>+{formatARS(taxAmt)}</Text>}
          </TouchableOpacity>
          {/* Totales */}
          {(discountAmt > 0 || taxAmt > 0) && (
            <View style={s.totalsBox}>
              <View style={s.totalsRow}><Text style={s.totalsLabel}>Subtotal</Text><Text style={s.totalsValue}>{formatARS(subtotal)}</Text></View>
              {discountAmt > 0 && <View style={s.totalsRow}><Text style={[s.totalsLabel, { color: VIOLET }]}>Descuento {discountPct}%</Text><Text style={[s.totalsValue, { color: VIOLET }]}>−{formatARS(discountAmt)}</Text></View>}
              {taxAmt > 0 && <View style={s.totalsRow}><Text style={s.totalsLabel}>IVA 21%</Text><Text style={s.totalsValue}>+{formatARS(taxAmt)}</Text></View>}
              <View style={[s.totalsRow, s.totalsRowFinal]}><Text style={s.totalsFinalLabel}>Total</Text><Text style={s.totalsFinalValue}>{formatARS(total)}</Text></View>
            </View>
          )}
          {/* Pago */}
          <Text style={[s.fieldLabel, { marginTop: 14 }]}>MEDIO DE PAGO</Text>
          <View style={s.paymentRow}>
            {PAYMENT_OPTIONS.map(opt => (
              <TouchableOpacity key={opt.key} style={[s.paymentOpt, payment === opt.key && { borderColor: opt.color, backgroundColor: opt.bg }]} onPress={() => setPayment(opt.key)}>
                <Text style={s.paymentEmoji}>{opt.emoji}</Text>
                <Text style={[s.paymentLabel, payment === opt.key && { color: opt.color, fontWeight: '700' }]}>{opt.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {/* Notas */}
          <Text style={[s.fieldLabel, { marginTop: 14 }]}>NOTAS</Text>
          <TextInput style={s.notesInput} value={notes} onChangeText={setNotes}
            placeholder="Notas especiales, instrucciones de entrega..."
            placeholderTextColor="#9CA3AF" multiline numberOfLines={3} textAlignVertical="top" />
        </View>

        {/* Requisitos pendientes */}
        {!isValid && (
          <View style={s.pendingBox}>
            <Text style={s.pendingTitle}>⚠️  Requisitos pendientes</Text>
            {!customer          && <Text style={s.pendingItem}>• Seleccionar cliente</Text>}
            {cart.length === 0  && <Text style={s.pendingItem}>• Agregar productos</Text>}
            {bolsaPending > 0   && <Text style={s.pendingItem}>• Elegir Bolsa Caramelo en {bolsaPending} producto{bolsaPending > 1 ? 's' : ''}</Text>}
          </View>
        )}
        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Footer sticky */}
      <View style={[s.footer, { paddingBottom: insets.bottom > 0 ? insets.bottom : 12 }]}>
        <View style={s.footerTop}>
          <View>
            <Text style={s.footerItems}>{cart.length} prod · {cart.reduce((a, i) => a + i.quantity, 0)} u.</Text>
            {bolsaPending > 0 && <Text style={s.footerBolsaPending}>🍬 {bolsaPending} sin confirmar</Text>}
            {(discountAmt > 0 || taxAmt > 0) && (
              <Text style={s.footerSub}>
                {discountAmt > 0 ? `−${formatARS(discountAmt)} desc.` : ''}
                {discountAmt > 0 && taxAmt > 0 ? '  ' : ''}
                {taxAmt > 0 ? `+${formatARS(taxAmt)} IVA` : ''}
              </Text>
            )}
          </View>
          <Text style={s.footerTotal}>{formatARS(total)}</Text>
        </View>
        <TouchableOpacity style={[s.submitBtn, !isValid && { opacity: 0.45 }]} onPress={() => isValid && setShowConfirmModal(true)} disabled={!isValid}>
          <Text style={s.submitBtnText}>✓  Crear Orden</Text>
        </TouchableOpacity>
      </View>

      {/* Modales */}
      <CustomerModal visible={showCustomerModal} onClose={() => setShowCustomerModal(false)} onSelect={c => setCustomer(c)} onNewCustomer={() => setShowCreateModal(true)} />
      <CreateCustomerModal visible={showCreateModal} onClose={() => setShowCreateModal(false)} onCreate={c => { setCustomer(c); }} />
      <ProductCatalogModal visible={showProductModal} onClose={() => setShowProductModal(false)} cartIds={cartIds} onAdd={addProduct} customerType={customerType} />
      {customer && cart.length > 0 && (
        <ConfirmModal visible={showConfirmModal} onClose={() => setShowConfirmModal(false)} onConfirm={handleSubmit}
          customer={customer} cart={cart} payment={payment} loading={submitting}
          discountAmt={discountAmt} taxAmt={taxAmt} total={total} discountPct={discountPct}
          submitProgress={submitProgress} submitStep={submitStep} />
      )}
    </SafeAreaView>
  );
}

const suc = StyleSheet.create({
  container:         { flex: 1, backgroundColor: '#F0FDF4' },
  inner:             { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  circle:            { width: 120, height: 120, borderRadius: 60, backgroundColor: SUCCESS, justifyContent: 'center', alignItems: 'center', marginBottom: 28, shadowColor: SUCCESS, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.35, shadowRadius: 16, elevation: 12 },
  checkIcon:         { fontSize: 56, color: '#fff', fontWeight: '900', lineHeight: 64 },
  title:             { fontSize: 28, fontWeight: '900', color: '#111827', marginBottom: 12, textAlign: 'center' },
  orderNumBadge:     { backgroundColor: '#DBEAFE', paddingHorizontal: 18, paddingVertical: 7, borderRadius: 20, marginBottom: 20 },
  orderNum:          { fontSize: 16, fontWeight: '800', color: PRIMARY, letterSpacing: 1 },
  summaryCard:       { width: '100%', backgroundColor: '#fff', borderRadius: 18, padding: 18, borderWidth: 1, borderColor: '#E5E7EB', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 3, marginBottom: 24, gap: 12 },
  summaryRow:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryKey:        { fontSize: 13, color: '#9CA3AF', fontWeight: '500' },
  summaryVal:        { fontSize: 14, fontWeight: '700', color: '#111827' },
  pmBadge:           { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  pmText:            { fontSize: 12, fontWeight: '700' },
  progressContainer: { width: '100%', alignItems: 'center', gap: 8, marginBottom: 20 },
  progressBg:        { width: '100%', height: 6, backgroundColor: '#D1FAE5', borderRadius: 3, overflow: 'hidden' },
  progressFill:      { height: 6, backgroundColor: SUCCESS, borderRadius: 3 },
  progressText:      { fontSize: 12, color: '#6B7280', fontWeight: '500' },
  skipBtn:           { paddingVertical: 12, paddingHorizontal: 28, borderRadius: 14, borderWidth: 2, borderColor: SUCCESS, backgroundColor: '#fff' },
  skipBtnText:       { color: SUCCESS, fontWeight: '800', fontSize: 14 },
});

const s = StyleSheet.create({
  container:          { flex: 1, backgroundColor: '#F9FAFB' },
  pageHeader:         { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12, flexWrap: 'wrap', gap: 6 },
  pageTitle:          { fontSize: 22, fontWeight: '800', color: '#111827' },
  statusPills:        { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  pill:               { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20, borderWidth: 1.5, borderColor: '#E5E7EB', backgroundColor: '#fff' },
  pillDone:           { borderColor: SUCCESS, backgroundColor: '#F0FDF4' },
  pillPending:        { borderColor: '#FCD34D', backgroundColor: '#FFFBEB' },
  pillText:           { fontSize: 11, fontWeight: '700', color: '#9CA3AF' },
  pillTextDone:       { color: SUCCESS },
  pillTextPending:    { fontSize: 11, fontWeight: '700', color: '#92400E' },
  pillLine:           { width: 12, height: 2, backgroundColor: '#E5E7EB' },
  section:            { backgroundColor: '#fff', borderRadius: 18, padding: 16, borderWidth: 1, borderColor: '#F3F4F6', elevation: 2 },
  sectionHeader:      { flexDirection: 'row', alignItems: 'center', marginBottom: 14, gap: 10 },
  sectionIcon:        { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: '#E5E7EB', justifyContent: 'center', alignItems: 'center', backgroundColor: '#F9FAFB' },
  sectionIconDone:    { borderColor: SUCCESS, backgroundColor: '#ECFDF5' },
  sectionTitle:       { fontSize: 15, fontWeight: '700', color: '#111827', flex: 1 },
  sectionCount:       { fontSize: 13, fontWeight: '400', color: '#9CA3AF' },
  addProductBtn:      { backgroundColor: PRIMARY, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
  addProductBtnText:  { color: '#fff', fontWeight: '700', fontSize: 13 },
  emptyCustomer:      { alignItems: 'center', paddingVertical: 24, borderWidth: 2, borderStyle: 'dashed', borderColor: '#E5E7EB', borderRadius: 14, backgroundColor: '#FAFAFA' },
  emptyCustomerText:  { fontSize: 14, color: '#9CA3AF', fontWeight: '500', marginBottom: 16 },
  customerBtns:       { flexDirection: 'row', gap: 10, paddingHorizontal: 8 },
  selectBtn:          { flex: 1, backgroundColor: PRIMARY, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  selectBtnText:      { color: '#fff', fontWeight: '700', fontSize: 13 },
  newCustomerBtn:     { flex: 1, backgroundColor: SUCCESS, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  newCustomerBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  customerCard:       { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#EFF6FF', borderRadius: 14, padding: 14, borderWidth: 2, borderColor: '#BFDBFE' },
  customerCardName:   { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 4 },
  customerCardSub:    { fontSize: 12, color: '#6B7280', marginTop: 2 },
  customerCardX:      { padding: 6, backgroundColor: 'rgba(59,130,246,0.15)', borderRadius: 20, marginLeft: 8 },
  customerCardXText:  { fontSize: 13, color: PRIMARY, fontWeight: '700' },
  changeBtn:          { marginTop: 10, paddingVertical: 10, borderWidth: 1.5, borderColor: '#BFDBFE', borderRadius: 12, alignItems: 'center', backgroundColor: '#fff' },
  changeBtnText:      { color: PRIMARY, fontWeight: '600', fontSize: 13 },
  emptyCart:          { alignItems: 'center', paddingVertical: 24, borderWidth: 2, borderStyle: 'dashed', borderColor: '#E5E7EB', borderRadius: 14, gap: 8 },
  emptyCartText:      { fontSize: 13, color: '#9CA3AF', fontWeight: '500' },
  bolsaAlert:         { backgroundColor: '#FEF3C7', borderWidth: 1.5, borderColor: '#FCD34D', borderRadius: 12, padding: 12 },
  bolsaAlertText:     { fontSize: 13, fontWeight: '600', color: '#92400E' },
  fieldLabel:         { fontSize: 11, fontWeight: '700', color: '#6B7280', letterSpacing: 0.5, marginBottom: 8 },
  paymentRow:         { flexDirection: 'row', gap: 8 },
  paymentOpt:         { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 14, borderWidth: 2, borderColor: '#E5E7EB', backgroundColor: '#F9FAFB', gap: 4 },
  paymentEmoji:       { fontSize: 20 },
  paymentLabel:       { fontSize: 11, fontWeight: '600', color: '#6B7280', textAlign: 'center' },
  notesInput:         { borderWidth: 2, borderColor: '#E5E7EB', borderRadius: 12, padding: 12, fontSize: 14, color: '#111827', minHeight: 80, backgroundColor: '#F9FAFB' },
  pendingBox:         { backgroundColor: '#FFFBEB', borderWidth: 1.5, borderColor: '#FDE68A', borderRadius: 14, padding: 14 },
  pendingTitle:       { fontSize: 13, fontWeight: '700', color: '#92400E', marginBottom: 6 },
  pendingItem:        { fontSize: 13, color: '#B45309', marginTop: 2 },
  footer:             { backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#F3F4F6', padding: 16, paddingBottom: 8, gap: 10 },
  footerTop:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  footerItems:        { fontSize: 13, color: '#6B7280', fontWeight: '500' },
  footerBolsaPending: { fontSize: 11, color: '#D97706', fontWeight: '700', marginTop: 1 },
  footerSub:          { fontSize: 11, color: '#9CA3AF', marginTop: 1 },
  footerTotal:        { fontSize: 20, fontWeight: '800', color: '#111827' },
  submitBtn:          { backgroundColor: PRIMARY, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  submitBtnText:      { color: '#fff', fontWeight: '800', fontSize: 16 },
  optional:           { fontSize: 12, fontWeight: '400', color: '#9CA3AF' },
  discountBox:        { backgroundColor: '#F5F3FF', borderWidth: 1.5, borderColor: '#DDD6FE', borderRadius: 14, padding: 14, marginBottom: 10 },
  checkRow:           { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkbox:           { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: '#D1D5DB', backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center' },
  checkboxOn:         { backgroundColor: VIOLET, borderColor: VIOLET },
  checkmark:          { color: '#fff', fontSize: 13, fontWeight: '800' },
  checkLabel:         { fontSize: 14, fontWeight: '600', color: '#374151' },
  discountInputRow:   { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 8 },
  discountInput:      { width: 80, borderWidth: 2, borderColor: '#C4B5FD', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 16, fontWeight: '700', color: '#111827', textAlign: 'center', backgroundColor: '#fff' },
  discountPct:        { fontSize: 16, fontWeight: '700', color: '#6B7280' },
  discountResult:     { backgroundColor: '#EDE9FE', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  discountResultText: { fontSize: 13, fontWeight: '700', color: VIOLET },
  ivaRow:             { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F9FAFB', borderWidth: 1.5, borderColor: '#E5E7EB', borderRadius: 14, padding: 14, marginBottom: 10 },
  ivaLeft:            { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ivaAmount:          { fontSize: 13, fontWeight: '700', color: '#374151' },
  totalsBox:          { backgroundColor: '#F9FAFB', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14, padding: 14, marginBottom: 10, gap: 8 },
  totalsRow:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalsLabel:        { fontSize: 13, color: '#6B7280' },
  totalsValue:        { fontSize: 13, fontWeight: '600', color: '#374151' },
  totalsRowFinal:     { borderTopWidth: 1, borderTopColor: '#E5E7EB', paddingTop: 8, marginTop: 4 },
  totalsFinalLabel:   { fontSize: 15, fontWeight: '700', color: '#111827' },
  totalsFinalValue:   { fontSize: 18, fontWeight: '800', color: '#111827' },
  typeRow:            { marginTop: 12, paddingTop: 12, borderTopWidth: 1.5, borderTopColor: '#BFDBFE' },
  typeLabel:          { fontSize: 11, fontWeight: '700', color: '#6B7280', letterSpacing: 0.5, marginBottom: 8 },
  typeBtns:           { flexDirection: 'row', gap: 8 },
  typeBtn:            { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, borderWidth: 2, borderColor: '#E5E7EB', backgroundColor: '#F9FAFB', gap: 4 },
  typeBtnActive:      { borderColor: PRIMARY, backgroundColor: '#EFF6FF' },
  typeBtnEmoji:       { fontSize: 18 },
  typeBtnText:        { fontSize: 11, fontWeight: '600', color: '#6B7280', textAlign: 'center' },
  typeBtnTextActive:  { color: PRIMARY, fontWeight: '800' },
});