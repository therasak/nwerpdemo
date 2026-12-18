import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import axios from 'axios';
import { toast } from 'react-toastify';
import Constants from '@constants/api';
import { format } from 'date-fns';
import LoaderSpinner from '@components/admin/LoaderSpinner';
import SmartDropdown from '@components/admin/SmartDropdown';
import DateInput from '@components/admin/DateInput';
import type { RootState } from '@store/index';
import type { OptionType } from '@models/common';

interface VoucherHistoryEntry {
    id: string;
    amount: number;
    type: 'credit' | 'debit' | 'used';
    description: string;
    grnId?: string;
    date: string;
}

interface Supplier {
    id: string;
    name: string;
    email: string;
    phone: string;
    voucherBalance: number;
    image?: string;
}

const SupplierVoucher: React.FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
    const [voucherHistory, setVoucherHistory] = useState<VoucherHistoryEntry[]>([]);
    const [amount, setAmount] = useState<string>('');
    const [description, setDescription] = useState<string>('');
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isAddingVoucher, setIsAddingVoucher] = useState<boolean>(false);
    const [searchTerm, setSearchTerm] = useState<string>('');
    const [isSearching, setIsSearching] = useState<boolean>(false);

    // Bank and payment method
    const [bankId, setBankId] = useState<string>('');
    const [paymentMethod, setPaymentMethod] = useState<string>('');
    const [receivedDate, setReceivedDate] = useState<Date | null>(new Date());
    const [bankAccountOptions, setBankAccountOptions] = useState<OptionType[]>([]);
    const [paymentMethodOptions, setPaymentMethodOptions] = useState<OptionType[]>([]);
    const [bankSearchKeyword, setBankSearchKeyword] = useState('');
    const [paymentMethodSearchKeyword, setPaymentMethodSearchKeyword] = useState('');

    // Pagination for voucher history
    const [historyPage, setHistoryPage] = useState<number>(1);
    const [historyLimit] = useState<number>(10);
    const [totalHistoryCount, setTotalHistoryCount] = useState<number>(0);
    const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
    const [hasMoreHistory, setHasMoreHistory] = useState<boolean>(false);

    // Fetch bank accounts
    useEffect(() => {
        const fetchBankAccounts = async () => {
            try {
                const response = await axios.get(Constants.FETCH_BANK_ACCOUNTS_WITH_SEARCH_URL, {
                    params: { search: bankSearchKeyword },
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (response.data.data.length > 0) {
                    const formattedBankAccounts = response.data.data.map((item: any) => {
                        let accountNumber = item.accountNumber ?? "";
                        let name = item.accountHoldername ?? "";
                        let bankName = item.bankName ?? "";
                        let formattedBankName = `[${accountNumber}] ${name} - ${bankName}`;
                        return {
                            id: item.id,
                            name: formattedBankName
                        };
                    });
                    setBankAccountOptions(formattedBankAccounts);
                } else {
                    setBankAccountOptions([]);
                }
            } catch (error) {
                console.error("Error fetching bank accounts:", error);
            }
        };
        fetchBankAccounts();
    }, [bankSearchKeyword, token]);

    // Fetch payment methods
    useEffect(() => {
        const fetchPaymentMethods = async () => {
            try {
                const response = await axios.get(Constants.GET_ALL_PAYMENT_MODES_URL, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (response.data.data) {
                    const formattedMethods = response.data.data.map((item: any) => ({
                        id: item.id,
                        name: item.name
                    }));
                    setPaymentMethodOptions(formattedMethods);
                }
            } catch (error) {
                console.error("Error fetching payment methods:", error);
            }
        };
        fetchPaymentMethods();
    }, [token]);

    // Debounce search
    useEffect(() => {
        const debounceTimer = setTimeout(() => {
            if (token) {
                fetchSuppliers(searchTerm);
            }
        }, 500);

        return () => clearTimeout(debounceTimer);
    }, [searchTerm, token]);

    useEffect(() => {
        if (token) {
            fetchSuppliers('');
        }
    }, [token]);

    const fetchSuppliers = async (search: string = '') => {
        try {
            setIsLoading(true);
            setIsSearching(true);

            const response = await axios.get(Constants.GET_SUPPLIERS_WITH_VOUCHER_URL, {
                params: {
                    search: search.trim(),
                    page: 1,
                    limit: 20
                },
                headers: { Authorization: `Bearer ${token}` }
            });

            setSuppliers(response.data.data || []);
        } catch (error: any) {
            console.error('Error fetching suppliers:', error);
            toast.error(error.response?.data?.message || 'Failed to fetch suppliers');
        } finally {
            setIsLoading(false);
            setIsSearching(false);
        }
    };

    const fetchVoucherHistory = async (supplierId: string, page: number = 1, append: boolean = false) => {
        try {
            if (append) {
                setIsLoadingMore(true);
            } else {
                setIsLoading(true);
            }

            const response = await axios.get(`${Constants.GET_SUPPLIER_VOUCHER_URL}/${supplierId}`, {
                params: {
                    page: page,
                    limit: historyLimit
                },
                headers: { Authorization: `Bearer ${token}` }
            });

            const { data } = response.data;
            const newHistory = data.voucherHistory || [];

            if (append) {
                setVoucherHistory(prev => [...prev, ...newHistory]);
            } else {
                setVoucherHistory(newHistory);
            }

            setTotalHistoryCount(data.totalCount || 0);
            setHasMoreHistory(data.hasMore || false);
            setHistoryPage(page);
        } catch (error) {
            console.error('Error fetching voucher history:', error);
            toast.error('Failed to fetch voucher history');
        } finally {
            setIsLoading(false);
            setIsLoadingMore(false);
        }
    };

    const handleSupplierSelect = (supplier: Supplier) => {
        setSelectedSupplier(supplier);
        setVoucherHistory([]);
        setHistoryPage(1);
        setHasMoreHistory(false);
        fetchVoucherHistory(supplier.id, 1, false);
    };

    const handleLoadMoreHistory = () => {
        if (selectedSupplier && hasMoreHistory) {
            fetchVoucherHistory(selectedSupplier.id, historyPage + 1, true);
        }
    };

    const handleAddVoucher = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!selectedSupplier) {
            toast.error('Please select a supplier');
            return;
        }

        const amountNumber = parseFloat(amount);
        if (isNaN(amountNumber) || amountNumber <= 0) {
            toast.error('Please enter a valid amount greater than 0');
            return;
        }

        if (!bankId) {
            toast.error('Please select a bank account');
            return;
        }

        if (!paymentMethod) {
            toast.error('Please select a payment method');
            return;
        }

        try {
            setIsAddingVoucher(true);
            await axios.post(
                Constants.ADD_SUPPLIER_VOUCHER_URL,
                {
                    supplierId: selectedSupplier.id,
                    amount: amountNumber,
                    description: description || `Advance payment added`,
                    bankId: bankId,
                    payment_method: paymentMethod,
                    received_on: receivedDate
                },
                { headers: { Authorization: `Bearer ${token}` } }
            );

            toast.success('Voucher added successfully');
            setAmount('');
            setDescription('');
            setBankId('');
            setPaymentMethod('');
            setReceivedDate(new Date());

            await fetchSuppliers(searchTerm);

            if (selectedSupplier) {
                fetchVoucherHistory(selectedSupplier.id, 1, false);
            }
        } catch (error: any) {
            console.error('Error adding voucher:', error);
            toast.error(error.response?.data?.message || 'Failed to add voucher');
        } finally {
            setIsAddingVoucher(false);
        }
    };

    const filteredSuppliers = suppliers.filter(supplier =>
        supplier.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        supplier.email?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const formatDate = (date: string) => {
        try {
            return format(new Date(date), 'dd MMM yyyy, HH:mm');
        } catch {
            return date;
        }
    };

    const getVoucherTypeLabel = (type: string) => {
        switch (type) {
            case 'credit': return 'Advance Added';
            case 'used': return 'Used for GRN';
            case 'debit': return 'Withdrawn';
            default: return type;
        }
    };

    const getVoucherTypeColor = (type: string) => {
        switch (type) {
            case 'credit': return 'text-green-600 bg-green-100';
            case 'used': return 'text-blue-600 bg-blue-100';
            case 'debit': return 'text-red-600 bg-red-100';
            default: return 'text-gray-600 bg-gray-100';
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950">Supplier Voucher Management</h1>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Left: Supplier Selection and Add Voucher */}
                <div className="bg-white rounded-lg shadow p-6">
                    <h2 className="text-lg font-semibold text-gray-900 mb-4">Add Voucher</h2>

                    {/* Supplier Search */}
                    <div className="mb-4">
                        <input
                            type="text"
                            placeholder="Search suppliers..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full border border-gray-300 rounded-md px-4 py-2 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                        {isSearching && (
                            <div className="text-xs text-gray-500 mt-1">Searching...</div>
                        )}
                    </div>

                    {/* Supplier List */}
                    <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-md mb-4">
                        {isLoading ? (
                            <div className="p-4 text-center">
                                <LoaderSpinner />
                            </div>
                        ) : filteredSuppliers.length === 0 ? (
                            <div className="p-4 text-center text-gray-500">No suppliers found</div>
                        ) : (
                            filteredSuppliers.map(supplier => (
                                <div
                                    key={supplier.id}
                                    onClick={() => handleSupplierSelect(supplier)}
                                    className={`p-3 cursor-pointer hover:bg-gray-50 border-b last:border-b-0 ${selectedSupplier?.id === supplier.id ? 'bg-purple-50' : ''
                                        }`}
                                >
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <div className="font-medium text-gray-900">{supplier.name}</div>
                                            <div className="text-sm text-gray-500">{supplier.email}</div>
                                        </div>
                                        <div className="text-right">
                                            <div className="text-sm font-semibold text-purple-600">
                                                ₹{supplier.voucherBalance.toFixed(2)}
                                            </div>
                                            <div className="text-xs text-gray-500">Balance</div>
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Selected Supplier Info */}
                    {selectedSupplier && (
                        <div className="bg-gray-50 rounded-md p-4 mb-4">
                            <div className="flex justify-between items-center">
                                <div>
                                    <div className="font-medium text-gray-900">{selectedSupplier.name}</div>
                                    <div className="text-sm text-gray-500">Voucher Balance: ₹{selectedSupplier.voucherBalance.toFixed(2)}</div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Add Voucher Form */}
                    <form onSubmit={handleAddVoucher} className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Amount <em className="text-red-500">*</em>
                            </label>
                            <input
                                type="number"
                                onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
                                placeholder="Enter amount"
                                className="w-full border border-gray-300 rounded-md px-4 py-2 focus:outline-none focus:ring-2 focus:ring-purple-600"
                                required
                            />
                        </div>

                        <div>
                            <DateInput
                                label="Paid Date"
                                onChange={(newDate) => setReceivedDate(newDate)}
                                value={receivedDate}
                                isRequired
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Payment Method <em className="text-red-500">*</em>
                            </label>
                            <SmartDropdown
                                items={paymentMethodOptions}
                                value={paymentMethodSearchKeyword}
                                onChange={setPaymentMethodSearchKeyword}
                                onSelect={(item) => setPaymentMethod((item as OptionType).id)}
                                selectedItem={paymentMethodOptions.find(mode => mode.id === paymentMethod) || null}
                                placeholder="Search or Select Payment Method"
                                serverside={false}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Pay From <em className="text-red-500">*</em>
                            </label>
                            <SmartDropdown
                                items={bankAccountOptions}
                                value={bankSearchKeyword}
                                placeholder="Search or Select Bank Account"
                                onChange={(keyword) => setBankSearchKeyword(keyword)}
                                onSelect={(item) => setBankId((item as OptionType).id)}
                                selectedItem={bankAccountOptions.find(bank => bank.id === bankId) || null}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Description (Optional)
                            </label>
                            <input
                                type="text"
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Enter description"
                                className="w-full border border-gray-300 rounded-md px-4 py-2 focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={!selectedSupplier || isAddingVoucher || !bankId || !paymentMethod}
                            className="w-full bg-purple-600 hover:bg-purple-700 text-white font-semibold py-2 px-4 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isAddingVoucher ? 'Adding...' : 'Add Voucher'}
                        </button>
                    </form>
                </div>

                {/* Right: Voucher History */}
                <div className="bg-white rounded-lg shadow p-6">
                    <h2 className="text-lg font-semibold text-gray-900 mb-4">
                        Voucher History
                        {selectedSupplier && (
                            <span className="text-sm font-normal text-gray-500 ml-2">
                                for {selectedSupplier.name}
                            </span>
                        )}
                        {selectedSupplier && totalHistoryCount > 0 && (
                            <span className="text-sm font-normal text-gray-400 ml-2">
                                ({totalHistoryCount} entries)
                            </span>
                        )}
                    </h2>

                    {!selectedSupplier ? (
                        <div className="text-center text-gray-500 py-8">
                            Select a supplier to view voucher history
                        </div>
                    ) : isLoading ? (
                        <div className="text-center py-8">
                            <LoaderSpinner />
                        </div>
                    ) : voucherHistory.length === 0 ? (
                        <div className="text-center text-gray-500 py-8">
                            No voucher history found
                        </div>
                    ) : (
                        <>
                            <div className="space-y-3 max-h-96 overflow-y-auto">
                                {voucherHistory.map((entry) => (
                                    <div key={entry.id} className="border rounded-md p-3">
                                        <div className="flex justify-between items-start">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getVoucherTypeColor(entry.type)}`}>
                                                        {getVoucherTypeLabel(entry.type)}
                                                    </span>
                                                </div>
                                                <div className="text-sm text-gray-600 mt-1">{entry.description}</div>
                                                <div className="text-xs text-gray-400 mt-1">{formatDate(entry.date)}</div>
                                            </div>
                                            <div className={`font-semibold ${entry.type === 'credit' ? 'text-green-600' :
                                                entry.type === 'used' || entry.type === 'debit' ? 'text-red-600' :
                                                    'text-gray-600'
                                                }`}>
                                                {entry.type === 'credit' ? '+' : '-'}₹{entry.amount.toFixed(2)}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* View More Button */}
                            {hasMoreHistory && (
                                <div className="mt-4 text-center">
                                    <button
                                        onClick={handleLoadMoreHistory}
                                        disabled={isLoadingMore}
                                        className="px-6 py-2 bg-purple-100 text-purple-700 hover:bg-purple-200 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        {isLoadingMore ? (
                                            <span className="flex items-center justify-center gap-2">
                                                <LoaderSpinner />
                                                Loading...
                                            </span>
                                        ) : (
                                            `View More (${voucherHistory.length}/${totalHistoryCount})`
                                        )}
                                    </button>
                                </div>
                            )}

                            {!hasMoreHistory && voucherHistory.length > 0 && (
                                <div className="mt-4 text-center text-sm text-gray-500">
                                    Showing all {voucherHistory.length} entries
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default SupplierVoucher;
