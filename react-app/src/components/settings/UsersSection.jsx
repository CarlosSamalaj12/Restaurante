import { useState } from 'react';
import { m } from 'framer-motion';
import api from '../../api';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { ConfirmDialog } from '../ConfirmDialog';
import { SettingsModal } from './SettingsModal';
import {
  Loader2,
  Plus,
  Edit,
  Trash2,
  Check,
  Shield,
  Lock
} from 'lucide-react';

export function UsersSection({ centers, roles, staffUsers, onReload }) {
  const [showWizard, setShowWizard] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const isCurrentSuperadmin = String(currentUser?.role || '').toLowerCase() === 'superadmin';
  const assignableRoles = isCurrentSuperadmin
    ? (roles || [])
    : (roles || []).filter((r) => String(r.slug || '').toLowerCase() !== 'superadmin');

  const [confirmDialog, setConfirmDialog] = useState({
    isOpen: false,
    title: '',
    message: '',
    itemName: '',
    itemDetail: '',
    confirmText: 'Eliminar Usuario',
    variant: 'danger',
    loading: false,
    onConfirm: () => {},
  });

  const closeConfirm = () => {
    setConfirmDialog((prev) => ({ ...prev, isOpen: false, loading: false }));
  };

  const handleCreated = () => {
    setShowWizard(false);
    onReload();
  };

  const handleDelete = (user) => {
    setConfirmDialog({
      isOpen: true,
      title: '¿Eliminar usuario del sistema?',
      message: 'El usuario perderá el acceso a las terminales y su PIN quedará deshabilitado.',
      itemName: user.full_name,
      itemDetail: `Rol asignado: ${user.role || 'Staff'}`,
      variant: 'danger',
      confirmText: 'Eliminar Usuario',
      loading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, loading: true }));
        try {
          await api.settings.deleteStaffUser(user.id);
          toast.success('Usuario eliminado');
          onReload();
          closeConfirm();
        } catch (e) {
          toast.error(e.message || 'Error al eliminar usuario');
          closeConfirm();
        }
      },
    });
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-5">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Usuarios del Sistema
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Administra cajeros, meseros, gerentes y códigos PIN de acceso
          </p>
        </div>
        <button
          onClick={() => setShowWizard(true)}
          className="group w-full sm:w-auto justify-center whitespace-nowrap shrink-0 bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 shadow-md shadow-indigo-500/20 hover:shadow-lg hover:shadow-indigo-500/30 transition-all duration-200 active:scale-[0.98] cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0 transition-transform group-hover:rotate-90 duration-200" />
          <span>Nuevo Usuario</span>
        </button>
      </div>

      <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-4 mb-4 text-xs text-amber-900 flex items-start sm:items-center gap-2 shadow-2xs">
        <span className="font-semibold shrink-0">Nota:</span>
        <span>Cada usuario utiliza su código PIN único para iniciar sesión y operar en los terminales.</span>
      </div>

      {/* User list */}
      <div className="space-y-2.5 mb-6">
        {staffUsers.map(user => {
          const isSuper = user.role === 'superadmin' || String(user.role_names || '').toLowerCase().includes('superadmin');
          return (
            <div key={user.id} className="group bg-white rounded-2xl p-4 border border-slate-200 hover:border-slate-300 transition-all duration-200 hover:shadow-sm flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
              <div className="flex items-center gap-3.5 flex-1 min-w-0">
                <div className={`w-11 h-11 shrink-0 rounded-2xl flex items-center justify-center text-white font-bold text-base shadow-sm ${
                  isSuper
                    ? 'bg-gradient-to-br from-purple-600 to-indigo-700'
                    : 'bg-gradient-to-br from-blue-500 to-indigo-600'
                }`}>
                  {user.full_name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-bold text-slate-900 text-[15px] break-words">{user.full_name}</p>
                    {isSuper && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-700 bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-200 whitespace-nowrap shrink-0">
                        <Shield className="w-2.5 h-2.5" /> Superadmin
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 truncate mt-0.5">{user.role_names || user.role}</p>
                </div>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-2.5 pt-2.5 sm:pt-0 border-t border-slate-100 sm:border-t-0 shrink-0">
                <span className="text-xs text-slate-500 font-mono bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200/80 shrink-0 font-medium">
                  PIN: {isSuper && !isCurrentSuperadmin ? '••••••' : (user.pin_code || '---')}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {isSuper && !isCurrentSuperadmin ? (
                    <button
                      disabled
                      className="p-2.5 rounded-xl bg-slate-100 text-slate-400 border border-slate-200/60 cursor-not-allowed flex items-center justify-center"
                      title="Cuenta protegida: solo un Superadministrador puede editarla"
                    >
                      <Lock className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      onClick={() => setEditingUser(user)}
                      className="p-2.5 rounded-xl transition-all duration-200 bg-blue-50/70 hover:bg-blue-100 text-blue-600 hover:text-blue-700 border border-blue-200/60 shadow-2xs hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer"
                      title="Editar usuario"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  )}
                  {isSuper ? (
                    <button
                      disabled
                      className="p-2.5 rounded-xl bg-slate-100 text-slate-300 border border-slate-200/60 cursor-not-allowed flex items-center justify-center"
                      title="El Superadministrador está protegido y no puede ser eliminado"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      onClick={() => handleDelete(user)}
                      className="p-2.5 rounded-xl transition-all duration-200 bg-rose-50/70 hover:bg-rose-100 text-rose-600 hover:text-rose-700 border border-rose-200/60 shadow-2xs hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer"
                      title="Eliminar usuario"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {showWizard && (
        <UserWizardModal
          centers={centers}
          roles={assignableRoles}
          onClose={() => setShowWizard(false)}
          onCreated={handleCreated}
        />
      )}

      {editingUser && (
        <EditUserModal
          user={editingUser}
          centers={centers}
          roles={assignableRoles}
          onClose={() => setEditingUser(null)}
          onSaved={onReload}
        />
      )}

      {/* Modal de confirmación estilizado */}
      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        onClose={closeConfirm}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        itemName={confirmDialog.itemName}
        itemDetail={confirmDialog.itemDetail}
        confirmText={confirmDialog.confirmText}
        variant={confirmDialog.variant}
        loading={confirmDialog.loading}
      />
    </div>
  );
}

// Roles Section

function UserWizardModal({ centers, roles, onClose, onCreated }) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({ name: '', pin: '', roleId: '', operationCenterId: '' });
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  const ROLE_COLORS = ['from-amber-400 to-orange-500', 'from-emerald-400 to-green-500', 'from-purple-400 to-indigo-500', 'from-blue-400 to-cyan-500', 'from-pink-400 to-rose-500'];
  const ROLE_ICONS = ['🍽️', '💰', '👑', '⚙️', '📋'];

  const handleSave = async () => {
    if (!form.operationCenterId) {
      toast.error('Selecciona un centro de trabajo');
      return;
    }
    if (!form.pin || form.pin.length !== 6) {
      toast.error('El PIN debe tener exactamente 6 dígitos numéricos');
      setStep(2);
      return;
    }
    if (!form.roleId) {
      toast.error('Selecciona un rol');
      return;
    }
    setLoading(true);
    try {
      const selectedRoleObj = (roles || []).find(r => r.id === form.roleId);
      const roleSlug = selectedRoleObj?.slug || 'waiter';
      const result = await api.settings.createStaffUser({
        fullName: form.name,
        pinCode: form.pin,
        role: roleSlug,
        operationCenterId: form.operationCenterId
      });
      await api.users.setRoles(result.userId, [form.roleId]);
      toast.success('¡Usuario creado!');
      onCreated();
    } catch (error) {
      toast.error(error.message || 'Error al crear usuario');
    } finally {
      setLoading(false);
    }
  };

  const selectedRoleIdx = Math.max(0, (roles || []).findIndex(r => r.id === form.roleId));
  const isDirty = Boolean(form.name.trim() || form.pin || form.roleId || form.operationCenterId);

  const stepper = (
    <div className="flex items-center justify-between mt-3">
      {['Nombre', 'PIN', 'Rol', 'Centro', 'Confirmar'].map((label, i) => {
        const isDone = step > i + 1;
        const isCurrent = step === i + 1;
        return (
          <div key={i} className="flex items-center">
            <button
              type="button"
              disabled={!isDone}
              onClick={() => isDone && setStep(i + 1)}
              title={label}
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                isDone
                  ? 'bg-primary-600 text-white hover:bg-primary-700 cursor-pointer'
                  : isCurrent
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-200 text-gray-500 cursor-default'
              }`}
            >
              {isDone ? <Check className="w-3 h-3" /> : i + 1}
            </button>
            {i < 4 && <div className={`w-4 sm:w-6 h-0.5 mx-1 ${isDone ? 'bg-primary-600' : 'bg-gray-200'}`} />}
          </div>
        );
      })}
    </div>
  );

  return (
    <SettingsModal
      onClose={onClose}
      title="Nuevo Usuario"
      headerExtra={stepper}
      isDirty={isDirty}
      disabled={loading}
      maxWidth="sm:max-w-md"
      bodyClassName="p-5"
      footer={({ requestClose }) => (
        <div className="flex gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Atrás
            </button>
          ) : (
            <button
              type="button"
              onClick={requestClose}
              className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>
          )}
          {step < 5 ? (
            <button
              type="button"
              onClick={() => {
                if (step === 1 && !form.name.trim()) {
                  toast.error('Ingresa el nombre');
                  return;
                }
                if (step === 2 && form.pin.length !== 6) {
                  toast.error('El PIN debe tener exactamente 6 dígitos numéricos');
                  return;
                }
                if (step === 3 && !form.roleId) {
                  toast.error('Selecciona un rol');
                  return;
                }
                if (step === 4 && !form.operationCenterId) {
                  toast.error('Selecciona un centro de trabajo');
                  return;
                }
                setStep(step + 1);
              }}
              className="flex-1 py-3 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Siguiente
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSave}
              disabled={loading}
              className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl disabled:opacity-50 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Crear Usuario'}
            </button>
          )}
        </div>
      )}
    >
          {step === 1 && (
            <div className="space-y-4">
              <p className="text-gray-500 text-sm">¿Cuál es el nombre del usuario?</p>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-lg focus:border-primary-500 focus:outline-none transition-colors"
                placeholder="Ej: Juan Perez"
                autoFocus
              />
            </div>
          )}
          {step === 2 && (
            <div className="space-y-4">
              <p className="text-gray-500 text-sm">¿Cuál es el PIN de acceso?</p>
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                value={form.pin}
                onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                className="w-full px-4 py-4 border-2 border-gray-200 rounded-xl text-2xl font-bold text-center tracking-widest focus:border-primary-500 focus:outline-none transition-colors"
                placeholder="••••••"
                maxLength={6}
                autoFocus
              />
              <p className="text-center text-xs text-gray-400">Exactamente 6 dígitos numéricos</p>
            </div>
          )}
          {step === 3 && (
            <div className="space-y-4">
              <p className="text-gray-500 text-sm">¿Cuál es su rol?</p>
              <div className="space-y-3">
                {(roles.length ? roles : []).map((role, idx) => (
                  <m.button
                    key={role.id}
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setForm({ ...form, roleId: role.id });
                      setStep(4);
                    }}
                    className={`w-full p-4 rounded-xl border-2 flex items-center gap-4 transition-all ${
                      form.roleId === role.id
                        ? 'border-primary-500 bg-primary-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className={`w-12 h-12 shrink-0 bg-gradient-to-br ${ROLE_COLORS[idx % ROLE_COLORS.length]} rounded-xl flex items-center justify-center text-2xl`}>
                      {ROLE_ICONS[idx % ROLE_ICONS.length]}
                    </div>
                    <div className="text-left min-w-0">
                      <p className="font-semibold text-gray-900">{role.name}</p>
                      <p className="text-xs text-gray-500">{role.description || role.slug}</p>
                    </div>
                  </m.button>
                ))}
              </div>
            </div>
          )}
          {step === 4 && (
            <div className="space-y-4">
              <p className="text-gray-500 text-sm">¿En qué centro trabaja?</p>
              <div className="space-y-2">
                {centers.map(center => (
                  <m.button
                    key={center.id}
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setForm({ ...form, operationCenterId: center.id });
                      setStep(5);
                    }}
                    className={`w-full p-4 rounded-xl border-2 flex items-center gap-4 transition-all ${
                      form.operationCenterId === center.id
                        ? 'border-primary-500 bg-primary-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="w-10 h-10 shrink-0 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center">
                      <div className="w-4 h-4 rounded-full bg-white/30" />
                    </div>
                    <div className="text-left min-w-0">
                      <p className="font-semibold text-gray-900">{center.name}</p>
                      <p className="text-xs text-gray-500">Centro de consumo</p>
                    </div>
                  </m.button>
                ))}
              </div>
            </div>
          )}
          {step === 5 && (
            <div className="space-y-4">
              <p className="text-gray-500 text-sm">Confirma los datos</p>
              <div className="bg-gradient-to-br from-purple-50 to-indigo-50 rounded-xl p-6 text-center">
                <div className={`w-16 h-16 bg-gradient-to-br ${ROLE_COLORS[selectedRoleIdx % ROLE_COLORS.length]} rounded-2xl flex items-center justify-center mx-auto mb-3 text-3xl`}>
                  {ROLE_ICONS[selectedRoleIdx % ROLE_ICONS.length]}
                </div>
                <p className="text-xl font-bold text-gray-900">{form.name}</p>
                <p className="text-sm text-gray-500">PIN: •••••{form.pin.slice(-2)}</p>
                <p className="text-sm font-medium text-primary-600 mt-1">{roles.find(r => r.id === form.roleId)?.name}</p>
                <p className="text-sm font-medium text-blue-600 mt-1">
                  Centro: {centers.find(c => c.id === form.operationCenterId)?.name}
                </p>
              </div>
            </div>
          )}
    </SettingsModal>
  );
}

// Edit User Modal

function EditUserModal({ user, centers, roles, onClose, onSaved }) {
  const [fullName, setFullName] = useState(user.full_name || '');
  const [pinCode, setPinCode] = useState(user.pin_code || '');
  const [centerId, setCenterId] = useState(user.operation_center_id || '');
  const [roleSlug, setRoleSlug] = useState(user.role || 'waiter');
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const isDirty =
    fullName !== (user.full_name || '') ||
    pinCode !== (user.pin_code || '') ||
    String(centerId || '') !== String(user.operation_center_id || '') ||
    roleSlug !== (user.role || 'waiter');

  const handleSave = async () => {
    if (!fullName.trim()) { toast.error('El nombre es requerido'); return; }
    if (pinCode.trim() && pinCode.trim().length !== 6) {
      toast.error('El nuevo PIN debe tener exactamente 6 dígitos numéricos');
      return;
    }

    setSaving(true);
    try {
      await api.settings.updateStaffUser(user.id, {
        fullName: fullName.trim(),
        pinCode: pinCode.trim() || undefined,
        role: roleSlug,
        operationCenterId: centerId || null,
      });

      const targetRole = (roles || []).find(r => r.slug === roleSlug);
      if (targetRole) {
        await api.users.setRoles(user.id, [targetRole.id]);
      }

      toast.success('Usuario actualizado');
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e.message || 'Error al actualizar usuario');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsModal
      onClose={onClose}
      title="Editar Usuario"
      isDirty={isDirty}
      disabled={saving}
      maxWidth="sm:max-w-md"
      bodyClassName="p-5 sm:p-6 space-y-4"
      footer={({ requestClose }) => (
        <div className="flex gap-3">
          <button
            type="button"
            onClick={requestClose}
            disabled={saving}
            className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex-1 py-3 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-xl disabled:opacity-50 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Guardar'}
          </button>
        </div>
      )}
    >
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
        <input
          type="text"
          value={fullName}
          onChange={e => setFullName(e.target.value)}
          className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-primary-500 focus:outline-none"
          autoFocus
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">PIN</label>
        <input
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          value={pinCode}
          onChange={e => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-primary-500 focus:outline-none"
          placeholder="Dejar vacío para mantener el actual"
          maxLength={6}
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Rol</label>
        <select
          value={roleSlug}
          onChange={e => setRoleSlug(e.target.value)}
          className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-primary-500 focus:outline-none bg-white"
        >
          {(roles || []).map(r => (
            <option key={r.id} value={r.slug}>{r.name} ({r.slug})</option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Centro de trabajo</label>
        <select
          value={centerId}
          onChange={e => setCenterId(e.target.value)}
          className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-primary-500 focus:outline-none bg-white"
        >
          <option value="">Seleccionar centro</option>
          {centers.map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>
    </SettingsModal>
  );
}

// Payments Section
