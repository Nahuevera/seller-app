import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  ActivityIndicator, RefreshControl, Modal, ScrollView,
  TextInput, Linking, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons      from '@expo/vector-icons/Ionicons';
import FontAwesome   from '@expo/vector-icons/FontAwesome5';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { customerService } from '@/src/api/services';
import { Customer } from '@/src/types';

const PRIMARY = '#3B82F6';

// ─── Helpers de acción ────────────────────────────────────────
const openPhone = (phone: string) => {
  Linking.openURL(`tel:${phone.replace(/\s/g, '')}`).catch(() =>
    Alert.alert('Error', 'No se pudo abrir la app de llamadas')
  );
};

const openWhatsApp = (phone: string) => {
  const clean  = phone.replace(/[\s\-().+]/g, '');
  const number = clean.startsWith('54') ? clean : `54${clean}`;
  Linking.openURL(`https://wa.me/${number}`).catch(() =>
    Alert.alert('Error', 'No se pudo abrir WhatsApp. ¿Está instalado?')
  );
};

const openEmail = (email: string) => {
  Linking.openURL(`mailto:${email}`).catch(() =>
    Alert.alert('Error', 'No se pudo abrir el cliente de correo')
  );
};

const openMaps = (customer: Customer) => {
  const lat  = (customer as any).latitude;
  const lng  = (customer as any).longitude;
  const addr = (customer as any).formatted_address || customer.address || '';

  let url: string;
  if (lat && lng) {
    url = `geo:${lat},${lng}?q=${lat},${lng}`;
  } else {
    url = `geo:0,0?q=${encodeURIComponent(addr)}`;
  }

  Linking.openURL(url).catch(() => {
    const dest = lat && lng ? `${lat},${lng}` : encodeURIComponent(addr);
    Linking.openURL(`https://maps.google.com/maps?q=${dest}`).catch(() =>
      Alert.alert('Error', 'No se pudo abrir la app de mapas')
    );
  });
};

// ─── Botón de acción ──────────────────────────────────────────
function ActionBtn({ icon, label, color, onPress }: {
  icon: React.ReactNode; label: string; color: string; onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.actionBtn, { borderColor: color + '33', backgroundColor: color + '10' }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      {icon}
      <Text style={[styles.actionLabel, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

// ─── Detail Modal ─────────────────────────────────────────────
function CustomerDetailModal({ customer, visible, onClose }: {
  customer: Customer | null; visible: boolean; onClose: () => void;
}) {
  if (!customer) return null;
  const initial = customer.name?.charAt(0).toUpperCase() ?? '?';

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.modalContainer}>
        <View style={styles.handle} />

        <View style={styles.modalHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={18} color="#374151" />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
          <Text style={styles.modalName}>{customer.name}</Text>

          {/* Acciones rápidas */}
          {(customer.phone || customer.email || customer.address) && (
            <View style={styles.actionsRow}>
              {customer.phone && (
                <ActionBtn
                  icon={<Ionicons name="call" size={20} color="#059669" />}
                  label="Llamar"
                  color="#059669"
                  onPress={() => openPhone(customer.phone!)}
                />
              )}
              {customer.phone && (
                <ActionBtn
                  icon={<FontAwesome name="whatsapp" size={20} color="#25D366" />}
                  label="WhatsApp"
                  color="#25D366"
                  onPress={() => openWhatsApp(customer.phone!)}
                />
              )}
              {customer.email && (
                <ActionBtn
                  icon={<MaterialIcons name="email" size={20} color="#2563EB" />}
                  label="Email"
                  color="#2563EB"
                  onPress={() => openEmail(customer.email!)}
                />
              )}
              {customer.address && (
                <ActionBtn
                  icon={<Ionicons name="location" size={20} color="#DC2626" />}
                  label="Mapa"
                  color="#DC2626"
                  onPress={() => openMaps(customer)}
                />
              )}
            </View>
          )}

          {/* Datos */}
          <View style={styles.infoSection}>
            {customer.email && (
              <TouchableOpacity style={styles.infoRow} onPress={() => openEmail(customer.email!)} activeOpacity={0.6}>
                <View style={[styles.infoIconWrap, { backgroundColor: '#EFF6FF' }]}>
                  <MaterialIcons name="email" size={20} color="#2563EB" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoLabel}>Email</Text>
                  <Text style={[styles.infoValue, styles.infoLink]}>{customer.email}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#D1D5DB" />
              </TouchableOpacity>
            )}

            {customer.phone && (
              <View style={styles.phoneBlock}>
                <View style={styles.phoneHeader}>
                  <View style={[styles.infoIconWrap, { backgroundColor: '#F0FDF4' }]}>
                    <Ionicons name="phone-portrait" size={20} color="#059669" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.infoLabel}>Teléfono</Text>
                    <Text style={styles.infoValue}>{customer.phone}</Text>
                  </View>
                </View>
                <View style={styles.phoneBtns}>
                  <TouchableOpacity
                    style={[styles.phoneBtn, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}
                    onPress={() => openPhone(customer.phone!)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="call" size={16} color="#059669" />
                    <Text style={[styles.phoneBtnText, { color: '#059669' }]}>Llamar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.phoneBtn, { backgroundColor: '#F0FFF4', borderColor: '#86EFAC' }]}
                    onPress={() => openWhatsApp(customer.phone!)}
                    activeOpacity={0.7}
                  >
                    <FontAwesome name="whatsapp" size={16} color="#25D366" />
                    <Text style={[styles.phoneBtnText, { color: '#25D366' }]}>WhatsApp</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {customer.address && (
              <TouchableOpacity style={styles.infoRow} onPress={() => openMaps(customer)} activeOpacity={0.6}>
                <View style={[styles.infoIconWrap, { backgroundColor: '#FEF2F2' }]}>
                  <Ionicons name="location" size={20} color="#DC2626" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoLabel}>Dirección</Text>
                  <Text style={[styles.infoValue, styles.infoLink]}>{customer.address}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#D1D5DB" />
              </TouchableOpacity>
            )}

            {customer.created_at && (
              <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
                <View style={[styles.infoIconWrap, { backgroundColor: '#F5F3FF' }]}>
                  <Ionicons name="calendar" size={20} color="#7C3AED" />
                </View>
                <View>
                  <Text style={styles.infoLabel}>Cliente desde</Text>
                  <Text style={styles.infoValue}>
                    {new Date(customer.created_at).toLocaleDateString('es-AR', {
                      day: '2-digit', month: 'long', year: 'numeric',
                    })}
                  </Text>
                </View>
              </View>
            )}
          </View>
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
export default function CustomersScreen() {
  const [customers,  setCustomers]  = useState<Customer[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error,      setError]      = useState('');
  const [selected,   setSelected]   = useState<Customer | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [search,     setSearch]     = useState('');

  const loadCustomers = useCallback(async () => {
    try {
      setError('');
      const res = await customerService.getCustomers({ limit: 500 });
      const list = (res as any)?.customers ?? (res.data as any)?.customers ?? [];
      setCustomers(list);
    } catch {
      setError('No se pudieron cargar los clientes');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { loadCustomers(); }, []);

  const onRefresh = () => { setRefreshing(true); loadCustomers(); };

  const filtered = useMemo(() => {
    if (!search.trim()) return customers;
    const q = search.trim().toLowerCase();
    return customers.filter(c =>
      c.name?.toLowerCase().includes(q) ||
      c.email?.toLowerCase().includes(q) ||
      c.phone?.includes(q)
    );
  }, [customers, search]);

  const renderItem = ({ item }: { item: Customer }) => {
    const initial = item.name?.charAt(0).toUpperCase() ?? '?';
    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => { setSelected(item); setShowDetail(true); }}
        activeOpacity={0.7}
      >
        <View style={styles.cardAvatar}>
          <Text style={styles.cardAvatarText}>{initial}</Text>
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.cardName}>{item.name}</Text>
          {item.email ? (
            <View style={styles.cardSubRow}>
              <MaterialIcons name="email" size={12} color="#9CA3AF" />
              <Text style={styles.cardSub}>{item.email}</Text>
            </View>
          ) : null}
          {item.phone ? (
            <View style={styles.cardSubRow}>
              <Ionicons name="call" size={12} color="#9CA3AF" />
              <Text style={styles.cardSub}>{item.phone}</Text>
            </View>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={20} color="#D1D5DB" />
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topBar}>
        <Text style={styles.pageTitle}>Clientes</Text>
        {!loading && !error && (
          <Text style={styles.pageSub}>{customers.length} clientes</Text>
        )}
      </View>

      <View style={styles.searchWrapper}>
        <Ionicons name="search" size={16} color="#9CA3AF" style={{ marginRight: 8 }} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Nombre, email o teléfono..."
          placeholderTextColor="#9CA3AF"
          autoCapitalize="none"
          autoCorrect={false}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={18} color="#9CA3AF" />
          </TouchableOpacity>
        )}
      </View>

      {!loading && !error && search.trim() !== '' && (
        <Text style={styles.countText}>{filtered.length} resultados</Text>
      )}

      {loading ? (
        <View style={styles.centered}><ActivityIndicator size="large" color={PRIMARY} /></View>
      ) : error ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={loadCustomers}>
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
              <Ionicons name="people-outline" size={48} color="#D1D5DB" />
              <Text style={styles.emptyText}>
                {search ? 'Sin resultados' : 'No hay clientes todavía'}
              </Text>
            </View>
          }
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        />
      )}

      <CustomerDetailModal
        customer={selected}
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
  searchWrapper:     { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', marginHorizontal: 16, marginBottom: 8, borderRadius: 14, borderWidth: 1.5, borderColor: '#E5E7EB', paddingHorizontal: 14, height: 46 },
  searchInput:       { flex: 1, fontSize: 14, color: '#111827' },
  countText:         { fontSize: 12, color: '#9CA3AF', paddingHorizontal: 20, paddingBottom: 6 },
  centered:          { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  errorText:         { color: '#DC2626', fontSize: 14, fontWeight: '600' },
  retryBtn:          { backgroundColor: PRIMARY, paddingHorizontal: 24, paddingVertical: 10, borderRadius: 12 },
  retryText:         { color: '#fff', fontWeight: '700' },
  emptyText:         { color: '#9CA3AF', fontSize: 15, fontWeight: '600' },
  list:              { padding: 16, paddingTop: 4 },
  card:              { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: '#F3F4F6', elevation: 2, flexDirection: 'row', alignItems: 'center', gap: 14 },
  cardAvatar:        { width: 46, height: 46, borderRadius: 23, backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center' },
  cardAvatarText:    { fontSize: 18, fontWeight: '800', color: PRIMARY },
  cardInfo:          { flex: 1, gap: 2 },
  cardName:          { fontSize: 15, fontWeight: '700', color: '#111827' },
  cardSubRow:        { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cardSub:           { fontSize: 12, color: '#6B7280' },
  // Modal
  modalContainer:    { flex: 1, backgroundColor: '#fff' },
  handle:            { width: 40, height: 4, backgroundColor: '#E5E7EB', borderRadius: 2, alignSelf: 'center', marginTop: 12 },
  modalHeader:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 },
  avatar:            { width: 64, height: 64, borderRadius: 32, backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center' },
  avatarText:        { fontSize: 28, fontWeight: '800', color: PRIMARY },
  closeBtn:          { padding: 8, backgroundColor: '#F3F4F6', borderRadius: 20 },
  modalBody:         { flex: 1, paddingHorizontal: 20 },
  modalName:         { fontSize: 24, fontWeight: '800', color: '#111827', marginBottom: 20 },
  actionsRow:        { flexDirection: 'row', gap: 10, marginBottom: 24, flexWrap: 'wrap' },
  actionBtn:         { flex: 1, minWidth: 90, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 14, borderWidth: 1.5 },
  actionLabel:       { fontSize: 13, fontWeight: '700' },
  // Info rows
  infoSection:       { backgroundColor: '#F9FAFB', borderRadius: 16, overflow: 'hidden' },
  infoRow:           { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  infoIconWrap:      { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  infoLabel:         { fontSize: 11, color: '#9CA3AF', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  infoValue:         { fontSize: 15, color: '#111827', fontWeight: '500', marginTop: 2 },
  infoLink:          { color: PRIMARY },
  // Footer
  modalFooter:       { padding: 20, borderTopWidth: 1, borderTopColor: '#F3F4F6' },
  closeModalBtn:     { backgroundColor: '#111827', borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  closeModalBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  // Bloque teléfono
  phoneBlock:        { borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  phoneHeader:       { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14 },
  phoneBtns:         { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 14 },
  phoneBtn:          { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 12, borderWidth: 1.5 },
  phoneBtnText:      { fontSize: 13, fontWeight: '700' },
});