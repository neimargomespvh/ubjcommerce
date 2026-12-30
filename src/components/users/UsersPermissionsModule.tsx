import React, { useMemo, useState } from 'react';
import type { Branch, PermissionKey, PermissionMap, Role, UserProfile } from '../../types/erp';
import { erpStorage } from '../../services/storage';
import { validate, UserRules } from '../../utils/validation';
import { audit } from '../../services/auditLogger';
import {
  ALL_PERMISSION_KEYS,
  PERMISSION_LABELS,
  ROLE_DEFINITIONS,
  can,
  canManageUser,
  roleLabel,
  roleLevel,
} from '../../services/permissions';
import {
  Users,
  Shield,
  Plus,
  Pencil,
  Trash2,
  Save,
  X,
  Check,
  RotateCcw,
  UserCheck,
  UserX,
  KeyRound,
} from 'lucide-react';

interface Props {
  currentUser: UserProfile;
  branch: Branch;
  onUsersChanged?: () => void;
}

type Tab = 'users' | 'permissions';

const emptyForm = (branch: Branch, companyId: string): UserProfile => ({
  id: '',
  name: '',
  email: '',
  role: 'cashier',
  companyId,
  branchId: branch.id,
  pin: '',
  isActive: true,
});

export const UsersPermissionsModule: React.FC<Props> = ({ currentUser, branch, onUsersChanged }) => {
  const [tab, setTab] = useState<Tab>('users');
  const [users, setUsers] = useState<UserProfile[]>(() => erpStorage.getUsers());
  const [matrix, setMatrix] = useState(() => erpStorage.getPermissionMatrix());
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [permRole, setPermRole] = useState<Role>('manager');
  const [draftPerms, setDraftPerms] = useState<PermissionMap>(() => matrix.manager);
  const [feedback, setFeedback] = useState<string | null>(null);

  const branches = useMemo(() => erpStorage.getBranches(), []);
  const canManage = can(currentUser, 'users.manage', matrix);
  const canEditPerms = can(currentUser, 'permissions.manage', matrix);

  const reload = () => {
    setUsers(erpStorage.getUsers());
    setMatrix(erpStorage.getPermissionMatrix());
    onUsersChanged?.();
  };

  const openCreate = () => {
    setIsNew(true);
    setFormError(null);
    setEditing(emptyForm(branch, currentUser.companyId));
  };

  const openEdit = (u: UserProfile) => {
    if (!canManageUser(currentUser, u) && currentUser.id !== u.id) {
      setFeedback('Você não pode editar um usuário de nível igual ou superior.');
      return;
    }
    setIsNew(false);
    setFormError(null);
    setEditing({ ...u });
  };

  const saveUser = () => {
    if (!editing) return;
    setFormError(null);

    const check = validate(
      [
        ...UserRules.filter((r) => r.field !== 'pin'),
        ...(editing.pin || !editing.id
          ? [{ field: 'pin', label: 'Senha/PIN', required: true as const, minLength: 8 }]
          : []),
      ],
      {
        name: editing.name,
        email: editing.email,
        pin: editing.pin || '',
      } as unknown as Record<string, unknown>
    );
    if (!check.ok) {
      setFormError(check.message || 'Campos obrigatórios inválidos.');
      return;
    }
    // Apenas Master (owner) pode criar ou promover Administrador
    if (editing.role === 'admin' && currentUser.role !== 'owner') {
      setFormError('Apenas o Master Admin pode liberar a função Administrador.');
      return;
    }

    // Hierarquia de papéis
    if (isNew || editing.id !== currentUser.id) {
      if (roleLevel(editing.role) >= roleLevel(currentUser.role) && currentUser.role !== 'owner') {
        setFormError('Você só pode atribuir funções abaixo do seu nível.');
        return;
      }
    }
    if (editing.role === 'owner' && currentUser.role !== 'owner') {
      setFormError('Apenas o proprietário pode definir outro owner.');
      return;
    }

    const existing = erpStorage.getUserByEmail(editing.email);
    if (existing && existing.id !== editing.id) {
      setFormError('Já existe um usuário com este e-mail.');
      return;
    }

    const toSave: UserProfile = {
      ...editing,
      id: editing.id || `usr_${Date.now().toString(36)}`,
      createdBy: editing.createdBy || currentUser.id,
      companyId: currentUser.companyId,
    };

    erpStorage.saveUser(toSave);
    if (isNew) audit.userCreated(toSave);
    else audit.userUpdated(toSave);
    setEditing(null);
    setFeedback(isNew ? 'Usuário cadastrado com sucesso.' : 'Usuário atualizado.');
    reload();
  };

  const toggleActive = (u: UserProfile) => {
    if (u.role === 'owner') {
      setFeedback('O proprietário não pode ser desativado.');
      return;
    }
    if (!canManageUser(currentUser, u)) {
      setFeedback('Sem permissão para alterar este usuário.');
      return;
    }
    const nextActive = u.isActive === false;
    erpStorage.saveUser({ ...u, isActive: nextActive });
    if (!nextActive) audit.userDeactivated(u);
    else audit.userUpdated({ ...u, isActive: true }, { isActive: true });
    reload();
  };

  const removeUser = (u: UserProfile) => {
    if (u.id === currentUser.id) {
      setFeedback('Você não pode excluir a si mesmo.');
      return;
    }
    if (!canManageUser(currentUser, u)) {
      setFeedback('Sem permissão para excluir este usuário.');
      return;
    }
    if (!window.confirm(`Excluir o usuário ${u.name}?`)) return;
    const ok = erpStorage.deleteUser(u.id);
    setFeedback(ok ? 'Usuário removido.' : 'Não foi possível remover.');
    reload();
  };

  const selectPermRole = (role: Role) => {
    setPermRole(role);
    setDraftPerms({ ...matrix[role] });
  };

  const togglePerm = (key: PermissionKey) => {
    if (permRole === 'owner') return;
    setDraftPerms((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const savePerms = () => {
    if (!canEditPerms) return;
    erpStorage.setRolePermissions(permRole, draftPerms);
    audit.permissionsChanged(permRole);
    setMatrix(erpStorage.getPermissionMatrix());
    setFeedback(`Permissões da função "${roleLabel(permRole)}" salvas.`);
    onUsersChanged?.();
  };

  const resetPerms = () => {
    if (!window.confirm('Restaurar matriz de permissões padrão de fábrica?')) return;
    erpStorage.resetPermissionMatrix();
    const m = erpStorage.getPermissionMatrix();
    setMatrix(m);
    setDraftPerms({ ...m[permRole] });
    setFeedback('Matriz restaurada para o padrão.');
    onUsersChanged?.();
  };

  // Agrupa permissões por módulo para a UI
  const permGroups: { title: string; keys: PermissionKey[] }[] = [
    { title: 'Visão e PDV', keys: ['dashboard.view', 'pos.access', 'pos.manage_cash'] },
    { title: 'Catálogo e Estoque', keys: ['products.view', 'products.edit', 'stock.view', 'stock.adjust'] },
    { title: 'Vendas e Compras', keys: ['sales.view', 'purchases.view', 'purchases.edit'] },
    { title: 'Financeiro e Fiscal', keys: ['financial.view', 'financial.edit', 'fiscal.view'] },
    { title: 'Cadastros', keys: ['customers.view', 'customers.edit'] },
    { title: 'Sync e Sistema', keys: ['sync.view', 'sync.configure', 'architecture.view'] },
    { title: 'Usuários e Segurança', keys: ['users.view', 'users.manage', 'permissions.manage', 'audit.view', 'audit.export'] },
  ];

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-50">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            Usuários e Permissões
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Cadastro de operadores e matriz de acesso por função (nível). Apenas administradores configuram permissões.
          </p>
        </div>
        <div className="flex gap-1 p-1 bg-white border border-slate-200 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
              tab === 'users' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            Usuários
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('permissions');
              setDraftPerms({ ...matrix[permRole] });
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1 ${
              tab === 'permissions' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            Funções e permissões
          </button>
        </div>
      </div>

      {feedback && (
        <div className="mb-4 text-xs bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg px-3 py-2 flex justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-emerald-600">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {tab === 'users' && (
        <div className="flex-1 overflow-auto">
          <div className="flex justify-between items-center mb-3">
            <p className="text-xs text-slate-500">{users.length} usuário(s) cadastrado(s)</p>
            {canManage && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500"
              >
                <Plus className="w-3.5 h-3.5" />
                Novo usuário
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-semibold">Nome</th>
                  <th className="px-4 py-3 font-semibold">E-mail</th>
                  <th className="px-4 py-3 font-semibold">Função</th>
                  <th className="px-4 py-3 font-semibold">Filial</th>
                  <th className="px-4 py-3 font-semibold">Senha/PIN</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const b = branches.find((x) => x.id === u.branchId);
                  const active = u.isActive !== false;
                  return (
                    <tr key={u.id} className={!active ? 'opacity-50' : ''}>
                      <td className="px-4 py-3 font-medium text-slate-900">{u.name}</td>
                      <td className="px-4 py-3 text-slate-600">{u.email}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                          {roleLabel(u.role)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{b?.name || u.branchId}</td>
                      <td className="px-4 py-3 font-mono text-slate-500">{u.pin ? '••••' : '—'}</td>
                      <td className="px-4 py-3">
                        {active ? (
                          <span className="text-emerald-600 inline-flex items-center gap-1">
                            <UserCheck className="w-3.5 h-3.5" /> Ativo
                          </span>
                        ) : (
                          <span className="text-rose-600 inline-flex items-center gap-1">
                            <UserX className="w-3.5 h-3.5" /> Inativo
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1">
                        {canManage && (
                          <>
                            <button
                              type="button"
                              title="Editar"
                              onClick={() => openEdit(u)}
                              className="p-1.5 rounded-md hover:bg-slate-100 text-slate-600"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title={active ? 'Desativar' : 'Ativar'}
                              onClick={() => toggleActive(u)}
                              className="p-1.5 rounded-md hover:bg-slate-100 text-slate-600"
                            >
                              {active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                            </button>
                            {u.role !== 'owner' && (
                              <button
                                type="button"
                                title="Excluir"
                                onClick={() => removeUser(u)}
                                className="p-1.5 rounded-md hover:bg-rose-50 text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {!canManage && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-3">
              Seu perfil permite apenas visualizar usuários. Peça a um administrador para cadastrar novos operadores.
            </p>
          )}
        </div>
      )}

      {tab === 'permissions' && (
        <div className="flex-1 overflow-auto flex flex-col lg:flex-row gap-4">
          <div className="lg:w-56 shrink-0 space-y-1">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-1 mb-2">
              Funções
            </p>
            {ROLE_DEFINITIONS.map((r) => (
              <button
                key={r.role}
                type="button"
                onClick={() => selectPermRole(r.role)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs transition ${
                  permRole === r.role
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="font-semibold">{r.label}</div>
                <div className={`text-[10px] mt-0.5 ${permRole === r.role ? 'text-indigo-100' : 'text-slate-400'}`}>
                  Nível {r.level} · {r.description}
                </div>
              </button>
            ))}
          </div>

          <div className="flex-1 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Permissões — {roleLabel(permRole)}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {permRole === 'owner'
                    ? 'Proprietário sempre tem acesso total (não editável).'
                    : 'Marque o que esta função pode fazer no sistema.'}
                </p>
              </div>
              {canEditPerms && permRole !== 'owner' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={resetPerms}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restaurar padrão
                  </button>
                  <button
                    type="button"
                    onClick={savePerms}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-500"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Salvar função
                  </button>
                </div>
              )}
            </div>

            {!canEditPerms && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">
                Você não tem permissão para alterar a matriz. Apenas visualização.
              </p>
            )}

            <div className="space-y-5">
              {permGroups.map((g) => (
                <div key={g.title}>
                  <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    {g.title}
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {g.keys.map((key) => {
                      const checked = draftPerms[key];
                      const locked = permRole === 'owner' || !canEditPerms;
                      return (
                        <label
                          key={key}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs ${
                            checked ? 'border-indigo-200 bg-indigo-50/60' : 'border-slate-150 bg-slate-50'
                          } ${locked ? 'cursor-default' : 'cursor-pointer hover:border-indigo-300'}`}
                        >
                          <input
                            type="checkbox"
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            checked={Boolean(checked)}
                            disabled={locked}
                            onChange={() => togglePerm(key)}
                          />
                          <span className="text-slate-800">{PERMISSION_LABELS[key]}</span>
                          {checked && <Check className="w-3 h-3 text-indigo-600 ml-auto" />}
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal formulário */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {isNew ? 'Novo usuário' : 'Editar usuário'}
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 rounded-md hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <label className="block text-xs">
                <span className="text-slate-500 font-medium">Nome completo</span>
                <input
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              </label>
              <label className="block text-xs">
                <span className="text-slate-500 font-medium">E-mail (login)</span>
                <input
                  type="email"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  value={editing.email}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs">
                  <span className="text-slate-500 font-medium">Função (nível)</span>
                  <select
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    value={editing.role}
                    onChange={(e) => setEditing({ ...editing, role: e.target.value as Role })}
                    disabled={editing.role === 'owner' && currentUser.role === 'owner' && editing.id === currentUser.id}
                  >
                    {ROLE_DEFINITIONS.filter(
                      (r) =>
                        currentUser.role === 'owner' ||
                        r.level < roleLevel(currentUser.role) ||
                        r.role === editing.role
                    ).map((r) => (
                      <option key={r.role} value={r.role}>
                        {r.label} (nível {r.level})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs">
                  <span className="text-slate-500 font-medium">Filial</span>
                  <select
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    value={editing.branchId}
                    onChange={(e) => setEditing({ ...editing, branchId: e.target.value })}
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block text-xs">
                <span className="text-slate-500 font-medium flex items-center gap-1">
                  <KeyRound className="w-3 h-3" /> Senha / PIN de acesso (4–6 dígitos)
                </span>
                <input
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                  value={editing.pin || ''}
                  maxLength={6}
                  onChange={(e) => setEditing({ ...editing, pin: e.target.value.replace(/\D/g, '') })}
                  placeholder="Ex: 1234"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={editing.isActive !== false}
                  onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                  disabled={editing.role === 'owner'}
                />
                Usuário ativo
              </label>
              {formError && (
                <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {formError}
                </div>
              )}
            </div>
            <div className="px-5 py-4 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 text-slate-600"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={saveUser}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-indigo-600 text-white font-semibold"
              >
                <Save className="w-3.5 h-3.5" />
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
