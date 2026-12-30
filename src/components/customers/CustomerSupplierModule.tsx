import React, { useState, useEffect } from 'react';
import { Customer, Supplier, Branch } from '../../types/erp';
import { erpStorage } from '../../services/storage';
import { validate, CustomerRules, SupplierRules, type FieldErrors } from '../../utils/validation';
import { applyMask, unmask } from '../../utils/masks';
import { syncEngine, generateUUID } from '../../services/syncEngine';
import { Users, Truck, Plus, Search, Mail, Phone, MapPin, X, CreditCard } from 'lucide-react';

interface CustomerSupplierModuleProps {
  branch: Branch;
}

export const CustomerSupplierModule: React.FC<CustomerSupplierModuleProps> = ({ branch }) => {
  const [activeTab, setActiveTab] = useState<'customers' | 'suppliers'>('customers');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Customer Form
  const [custName, setCustName] = useState('');
  const [custType, setCustType] = useState<'individual' | 'corporate'>('individual');
  const [custCpfCnpj, setCustCpfCnpj] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custCreditLimit, setCustCreditLimit] = useState<number>(1000);

  // Supplier Form
  const [supName, setSupName] = useState('');
  const [supTradeName, setSupTradeName] = useState('');
  const [supCnpj, setSupCnpj] = useState('');
  const [supIe, setSupIe] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supContact, setSupContact] = useState('');

  const loadData = () => {
    setCustomers(erpStorage.getCustomers());
    setSuppliers(erpStorage.getSuppliers());
  };

  useEffect(() => {
    loadData();
  }, [branch.id]);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validate(CustomerRules, {
      name: custName,
      cpfCnpj: unmask(custType === 'corporate' ? 'cnpj' : 'cpf', custCpfCnpj),
      email: custEmail,
      zipCode: undefined,
      state: branch.state,
    } as unknown as Record<string, unknown>);
    setFieldErrors(check.errors);
    if (!check.ok) {
      alert(check.message || 'Campos obrigatórios inválidos.');
      return;
    }
    const newCustomer: Customer = {
      id: generateUUID(),
      companyId: branch.companyId,
      type: custType,
      name: custName,
      cpfCnpj: unmask(custType === 'corporate' ? 'cnpj' : 'cpf', custCpfCnpj),
      email: custEmail,
      phone: custPhone,
      address: custAddress,
      city: branch.city,
      state: branch.state,
      zipCode: '76800-000',
      creditLimit: custCreditLimit,
      outstandingBalance: 0,
      totalPurchases: 0,
      createdAt: new Date().toISOString(),
    };

    erpStorage.saveCustomer(newCustomer);
    syncEngine.queueEvent('customer', 'insert', newCustomer.id, newCustomer);

    setCustName('');
    setCustCpfCnpj('');
    setCustEmail('');
    setCustPhone('');
    setCustAddress('');
    setIsModalOpen(false);
    loadData();
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validate(SupplierRules, {
      name: supName,
      cnpj: unmask('cnpj', supCnpj),
      email: supEmail,
      state: branch.state,
    } as unknown as Record<string, unknown>);
    setFieldErrors(check.errors);
    if (!check.ok) {
      alert(check.message || 'Campos obrigatórios inválidos.');
      return;
    }
    const newSup: Supplier = {
      id: generateUUID(),
      companyId: branch.companyId,
      name: supName,
      tradeName: supTradeName,
      cnpj: unmask('cnpj', supCnpj),
      ie: supIe,
      email: supEmail,
      phone: supPhone,
      contactPerson: supContact,
      city: branch.city,
      state: branch.state,
      createdAt: new Date().toISOString(),
    };

    erpStorage.saveSupplier(newSup);
    syncEngine.queueEvent('customer', 'insert', newSup.id, newSup);

    setSupName('');
    setSupTradeName('');
    setSupCnpj('');
    setSupIe('');
    setSupEmail('');
    setSupPhone('');
    setSupContact('');
    setIsModalOpen(false);
    loadData();
  };

  const filteredCustomers = customers.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) || c.cpfCnpj.includes(search)
  );

  const filteredSuppliers = suppliers.filter(s =>
    s.name.toLowerCase().includes(search.toLowerCase()) ||
    s.cnpj.includes(search) ||
    s.tradeName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Clientes & Fornecedores (CRM)</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Cadastro de parceiros comerciais, limites de crédito para crediário e histórico.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>{activeTab === 'customers' ? 'Novo Cliente' : 'Novo Fornecedor'}</span>
        </button>
      </div>

      {/* Tabs & Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm mb-5 flex flex-col md:flex-row items-center gap-4">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={`Buscar por nome, razão social ou CPF/CNPJ...`}
            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-xs"
          />
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
          <button
            onClick={() => setActiveTab('customers')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'customers' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Clientes ({customers.length})
          </button>
          <button
            onClick={() => setActiveTab('suppliers')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'suppliers' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Fornecedores ({suppliers.length})
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex-1 overflow-hidden flex flex-col">
        <div className="overflow-y-auto flex-1">
          {activeTab === 'customers' ? (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0">
                <tr>
                  <th className="py-3 px-4">Nome do Cliente</th>
                  <th className="py-3 px-4">Tipo / CPF / CNPJ</th>
                  <th className="py-3 px-4">Contato (Telefone / Email)</th>
                  <th className="py-3 px-4">Endereço</th>
                  <th className="py-3 px-4 text-right">Limite de Crédito</th>
                  <th className="py-3 px-4 text-right">Saldo Devedor</th>
                  <th className="py-3 px-4 text-right">Total Compras</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCustomers.map(c => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">{c.name}</td>
                    <td className="py-3 px-4 font-mono">
                      <div>{c.cpfCnpj}</div>
                      <div className="text-[10px] text-slate-600 uppercase">
                        {c.type === 'individual' ? 'Pessoa Física' : 'Pessoa Jurídica'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <div>{c.phone}</div>
                      <div className="text-[10px] text-slate-600">{c.email}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <div>{c.address}</div>
                      <div className="text-[10px] text-slate-600">{c.city} - {c.state}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-800 tabular-nums">
                      R$ {c.creditLimit.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                      <span className={c.outstandingBalance > 0 ? 'text-rose-600' : 'text-slate-400'}>
                        R$ {c.outstandingBalance.toFixed(2)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 tabular-nums">
                      R$ {c.totalPurchases.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0">
                <tr>
                  <th className="py-3 px-4">Razão Social / Nome Fantasia</th>
                  <th className="py-3 px-4">CNPJ / IE</th>
                  <th className="py-3 px-4">Representante / Contato</th>
                  <th className="py-3 px-4">Telefone & E-mail</th>
                  <th className="py-3 px-4">Município / UF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSuppliers.map(s => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{s.tradeName || s.name}</div>
                      <div className="text-[10px] text-slate-600">{s.name}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">
                      <div>CNPJ: {s.cnpj}</div>
                      <div className="text-[10px] text-slate-600">IE: {s.ie}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-800 font-medium">{s.contactPerson}</td>
                    <td className="py-3 px-4 text-slate-600">
                      <div>{s.phone}</div>
                      <div className="text-[10px] text-slate-600">{s.email}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-mono">
                      {s.city} / {s.state}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* CREATE MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">
                {activeTab === 'customers' ? 'Cadastrar Novo Cliente' : 'Cadastrar Novo Fornecedor'}
              </h3>
              <button onClick={() => setIsModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {activeTab === 'customers' ? (
              <form onSubmit={handleSaveCustomer} className="p-6 space-y-4 text-xs">
                {Object.keys(fieldErrors).length > 0 && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 text-rose-800 px-3 py-2 text-[11px]">
                    {Object.values(fieldErrors).map((msg, i) => <div key={i}>• {msg}</div>)}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Tipo de Pessoa *</label>
                    <select
                      value={custType}
                      onChange={e => setCustType(e.target.value as any)}
                      className="w-full px-3 py-2 border rounded-lg"
                    >
                      <option value="individual">Pessoa Física (PF)</option>
                      <option value="corporate">Pessoa Jurídica (PJ)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">CPF ou CNPJ *</label>
                    <input
                      type="text"
                      required
                      value={custCpfCnpj}
                      onChange={e => setCustCpfCnpj(applyMask(custType === 'corporate' ? 'cnpj' : 'cpf', e.target.value))}
                      placeholder="Ex: 000.000.000-00"
                      className="w-full px-3 py-2 border rounded-lg font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nome Completo / Razão Social *</label>
                  <input
                    type="text"
                    required
                    value={custName}
                    onChange={e => setCustName(e.target.value)}
                    placeholder="Ex: Maria das Graças Ferreira"
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Telefone / WhatsApp *</label>
                    <input
                      type="text"
                      required
                      value={custPhone}
                      onChange={e => setCustPhone(applyMask('phone', e.target.value))}
                      placeholder="(69) 99999-0000"
                      className="w-full px-3 py-2 border rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">E-mail</label>
                    <input
                      type="email"
                      value={custEmail}
                      onChange={e => setCustEmail(e.target.value)}
                      placeholder="cliente@email.com"
                      className="w-full px-3 py-2 border rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Endereço Residencial/Comercial</label>
                  <input
                    type="text"
                    value={custAddress}
                    onChange={e => setCustAddress(e.target.value)}
                    placeholder="Rua, Número, Bairro"
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Limite de Crédito para Crediário (R$)</label>
                  <input
                    type="number"
                    step="50"
                    value={custCreditLimit}
                    onChange={e => setCustCreditLimit(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 border rounded-lg font-mono font-bold"
                  />
                </div>

                <div className="pt-3 border-t flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 border rounded-lg text-slate-600"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg"
                  >
                    Salvar Cliente
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSaveSupplier} className="p-6 space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Razão Social *</label>
                  <input
                    type="text"
                    required
                    value={supName}
                    onChange={e => setSupName(e.target.value)}
                    placeholder="Ex: Indústria e Comércio de Alimentos S.A."
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Nome Fantasia *</label>
                    <input
                      type="text"
                      required
                      value={supTradeName}
                      onChange={e => setSupTradeName(e.target.value)}
                      placeholder="Ex: Alimentos do Campo"
                      className="w-full px-3 py-2 border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">CNPJ *</label>
                    <input
                      type="text"
                      required
                      value={supCnpj}
                      onChange={e => setSupCnpj(applyMask('cnpj', e.target.value))}
                      placeholder="00.000.000/0001-00"
                      className="w-full px-3 py-2 border rounded-lg font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Inscrição Estadual (IE)</label>
                    <input
                      type="text"
                      value={supIe}
                      onChange={e => setSupIe(applyMask('ie', e.target.value))}
                      placeholder="Ex: 00000001892837"
                      className="w-full px-3 py-2 border rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Representante Comercial</label>
                    <input
                      type="text"
                      value={supContact}
                      onChange={e => setSupContact(e.target.value)}
                      placeholder="Ex: Marcos Vendas"
                      className="w-full px-3 py-2 border rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Telefone Comercial *</label>
                    <input
                      type="text"
                      required
                      value={supPhone}
                      onChange={e => setSupPhone(applyMask('phone', e.target.value))}
                      placeholder="(11) 4004-0000"
                      className="w-full px-3 py-2 border rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">E-mail Comercial *</label>
                    <input
                      type="email"
                      required
                      value={supEmail}
                      onChange={e => setSupEmail(e.target.value)}
                      placeholder="pedidos@fornecedor.com.br"
                      className="w-full px-3 py-2 border rounded-lg"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 border rounded-lg text-slate-600"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg"
                  >
                    Salvar Fornecedor
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
