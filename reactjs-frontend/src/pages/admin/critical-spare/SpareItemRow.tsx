import React, {useEffect, useState} from 'react';
import {Trash2Icon, XCircle} from 'lucide-react';
import axios from 'axios';
import Constants from '@constants/api';
import {useDebounce} from '@hooks/useDebounce';
import SmartDropdown from '@components/admin/SmartDropdown';
import type {OptionType} from '@models/common';

// ================= TYPES =================

export interface Spare {
    _id: string;
    spareName: string;
    spareCode: string;
    spareImage?: string;
    price: number;
    color?: string;
    unit?: {_id: string; name: string} | string | null;
    description?: string;
}

export interface SpareResponse {
    data: Spare[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

export interface Tax {
    _id: string;
    tax_name: string;
    tax_rate: number;
    total_tax_rate: number;
    status?: boolean;
}

export interface SpareItem {
    id: string; // local row id
    spareId: string;
    spareName: string;
    spareCode: string;
    spareImage?: string; // display-only, not part of SparePurchase.spares schema
    color?: string; // display-only, not part of SparePurchase.spares schema
    price: number;
    unit: string;
    unitName?: string;
    description: string;
    qty: number;
    amount: number; // base amount = qty * price
    tax: string | null; // tax _id
    taxValue: number;
}

export const createEmptySpareItem = (): SpareItem => ({
    id: crypto.randomUUID(),
    spareId: '',
    spareName: '',
    spareCode: '',
    price: 0,
    unit: '',
    unitName: '',
    description: '',
    qty: 1,
    amount: 0,
    tax: null,
    taxValue: 0,
});

// ================= ROW =================

interface SpareItemRowProps {
    item: SpareItem;
    currencySymbol: string;
    taxes: Tax[];
    availableItems: SpareItem[];
    onChange: (updatedItem: SpareItem) => void;
    onDelete: (item: SpareItem) => void;
    token: string | null;
}

const SpareItemRow: React.FC<SpareItemRowProps> = ({
    item,
    currencySymbol,
    taxes,
    availableItems,
    onChange,
    onDelete,
    token,
}) => {
    const [searchInput, setSearchInput] = useState(item.spareCode || '');
    const [spares, setSpares] = useState<Spare[]>([]);
    const [_isLoadingSpares, setIsLoadingSpares] = useState(false);
    const debouncedSearchTerm = useDebounce(searchInput, 400);

    // Keep the input text in sync if the row's spare changes from outside
    // (e.g. cleared, or filled in from a selected Spare Request).
    useEffect(() => {
        setSearchInput(item.spareCode || '');
    }, [item.spareId, item.spareCode]);

    useEffect(() => {
        const fetchSpares = async () => {
            try {
                setIsLoadingSpares(true);

                const response = await axios.get<SpareResponse>(
                    Constants.SPARE_CONTROLLERS,
                    {
                        params: {search: debouncedSearchTerm, page: 1, limit: 10},
                        headers: {Authorization: `Bearer ${token}`},
                    }
                );

                const results = response.data.data.filter((s: Spare) => {
                    if (s._id === item.spareId) return true;
                    const isSelectedInOtherRow = availableItems.some(
                        (existingItem: SpareItem) =>
                            existingItem.spareId === s._id && existingItem.id !== item.id
                    );
                    return !isSelectedInOtherRow;
                });

                setSpares(results);
            } catch (error) {
                console.error('Error fetching spares:', error);
                setSpares([]);
            } finally {
                setIsLoadingSpares(false);
            }
        };

        fetchSpares();
    }, [debouncedSearchTerm, token, availableItems, item.id, item.spareId]);

    // Select by spare code — label/search is the code, not the name.
    const spareOptions: OptionType[] = spares.map((s) => ({id: s._id, name: s.spareCode}));

    const recalc = (next: Partial<SpareItem>) => {
        const merged = {...item, ...next};
        const baseAmount = (merged.qty || 0) * (merged.price || 0);
        const selectedTax = taxes.find((t) => t._id === merged.tax);
        const taxValue = selectedTax ? (baseAmount * selectedTax.total_tax_rate) / 100 : 0;

        onChange({
            ...merged,
            amount: baseAmount,
            taxValue,
        });
    };

    const handleSelectSpare = (option: OptionType) => {
        const selected = spares.find((s) => s._id === option.id);
        if (!selected) return;

        setSearchInput(selected.spareCode);

        const unitId =
            typeof selected.unit === 'object' && selected.unit ? selected.unit._id : (selected.unit as string) || '';
        const unitName = typeof selected.unit === 'object' && selected.unit ? selected.unit.name : '';

        // Spare model has no tax field, so tax stays whatever was already
        // selected on the row (default: none) — pick it manually per row.
        recalc({
            spareId: selected._id,
            spareName: selected.spareName,
            spareCode: selected.spareCode,
            spareImage: selected.spareImage,
            color: selected.color,
            description: selected.description || '',
            price: selected.price ?? 0,
            unit: unitId,
            unitName,
            qty: item.qty || 1,
        });
    };

    // Clears the selected spare on this row so a new one can be picked,
    // without deleting the row itself.
    const handleClearSpare = () => {
        setSearchInput('');
        onChange({
            ...item,
            spareId: '',
            spareName: '',
            spareCode: '',
            spareImage: undefined,
            color: undefined,
            price: 0,
            unit: '',
            unitName: '',
            description: '',
            tax: null,
            taxValue: 0,
            amount: 0,
            qty: 1,
        });
    };

    return (
        <tr>
            <td className="p-2 border-b border-gray-200 min-w-[240px] relative z-10">
                <div className="flex items-center gap-2">
                    {/* {item.spareImage && (
                        <img
                            src={`${Constants.API_BASE_URL}${item.spareImage}`}
                            alt={item.spareCode}
                            className="w-8 h-8 rounded object-cover border border-gray-200 shrink-0"
                        />
                    )} */}
                    {/* {item.color && (
                        <span
                            className="w-3 h-3 rounded-full border border-gray-300 shrink-0"
                            style={{ backgroundColor: item.color }}
                            title={item.color}
                        />
                    )} */}
                    <div className="flex-1 relative">
                        <SmartDropdown
                            items={spareOptions}
                            value={searchInput}
                            onChange={setSearchInput}
                            onSelect={(opt) => handleSelectSpare(opt as OptionType)}
                            selectedItem={item.spareId ? {id: item.spareId, name: item.spareCode} : null}
                            placeholder="Search by spare code..."
                            // isLoading={isLoadingSpares}
                            serverside
                        />
                    </div>
                    {item.spareId && (
                        <button
                            type="button"
                            onClick={handleClearSpare}
                            title="Clear selected spare"
                            className="text-gray-400 hover:text-red-600 shrink-0"
                        >
                            <XCircle size={16} />
                        </button>
                    )}
                </div>
                {/* {item.spareName && (
                    <p className="mt-1 text-xs text-gray-500 truncate">{item.spareName}</p>
                )} */}
            </td>
            <td className="p-2 border-b border-gray-200">
                <input
                    type="text"
                    value={item.description}
                    onChange={(e) => recalc({description: e.target.value})}
                    className="border border-gray-300 rounded-md px-2 py-1 w-full text-sm text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                    placeholder="Description"
                />
            </td>
            <td className="p-2 border-b border-gray-200 text-sm text-gray-700">{item.unitName || '-'}</td>
            <td className="p-2 border-b border-gray-200">
                <input
                    type="number"
                    min={1}
                    step={1}
                    value={item.qty}
                    onChange={(e) => recalc({qty: Number(e.target.value) || 1})}
                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                    className="border border-gray-300 rounded-md px-2 py-1 w-20 text-sm text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                />
            </td>
            <td className="p-2 border-b border-gray-200">
                <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={item.price}
                    onChange={(e) => recalc({price: Number(e.target.value) || 0})}
                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                    className="border border-gray-300 rounded-md px-2 py-1 w-24 text-sm text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                />
            </td>
            <td className="p-2 border-b border-gray-200">
                <select
                    value={item.tax || ''}
                    onChange={(e) => recalc({tax: e.target.value || null})}
                    className="border border-gray-300 rounded-md px-2 py-1 w-28 text-sm text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                >
                    <option value="">None</option>
                    {taxes.map((t) => (
                        <option key={t._id} value={t._id}>
                            {t.tax_name} ({t.total_tax_rate}%)
                        </option>
                    ))}
                </select>
            </td>
            <td className="p-2 border-b border-gray-200 text-sm font-medium text-gray-950 whitespace-nowrap">
                {currencySymbol}
                {(item.amount + item.taxValue).toFixed(2)}
            </td>
            <td className="p-2 border-b border-gray-200 text-center">
                <button
                    type="button"
                    onClick={() => onDelete(item)}
                    className="text-red-600 hover:text-red-800"
                    title="Remove row"
                >
                    <Trash2Icon size={16} />
                </button>
            </td>
        </tr>
    );
};

export default SpareItemRow;