import React, {useState, useEffect, useRef} from 'react';
import axios from 'axios';
import {useSelector} from 'react-redux';
import {useDebounce} from '@hooks/useDebounce';
import type {RootState} from '@store/index';
import Constants from '@constants/api';
import {FaTrash} from 'react-icons/fa';
import type {SpareItem} from './SpareRequestForm';

interface Unit {
    _id: string;
    unit_name: string;
}

interface Spare {
    _id: string;
    spareName: string;
    spareCode: string;
    spareImage?: string;
    price: number;
    color?: string;
    unit?: Unit | null;
    description?: string;
}

interface SpareResponse {
    data: Spare[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

interface SpareTableRowProps {
    item: SpareItem;
    availableItems: SpareItem[];
    onInLineItemChange: (updatedItem: SpareItem) => void;
    onDeleteItem: (item: SpareItem) => void;
}

const SpareTableRow: React.FC<SpareTableRowProps> = ({
    item,
    availableItems,
    onInLineItemChange,
    onDeleteItem,
}) => {
    const {token} = useSelector((state: RootState) => state.auth);
    const [searchInput, setSearchInput] = useState<string>(item.name || '');
    const debouncedSearchTerm = useDebounce(searchInput, 700);
    const [spares, setSpares] = useState<Spare[]>([]);
    const [showDropdown, setShowDropdown] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const [isLoadingSpares, setIsLoadingSpares] = useState(false);
    const searchRef = useRef<HTMLDivElement>(null);
    const dropdownRef = useRef<HTMLUListElement>(null);

    // Hide dropdown when clicked outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
                setShowDropdown(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Fetch spares from API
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
                    if (s._id === item.id) return true;
                    const isSelectedInOtherRow = availableItems.some(
                        (existingItem: SpareItem) =>
                            existingItem.id === s._id && existingItem.id !== item.id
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
    }, [debouncedSearchTerm, token, availableItems, item.id]);

    // Auto scroll active item
    useEffect(() => {
        if (activeIndex > -1 && dropdownRef.current) {
            const activeItem = dropdownRef.current.children[activeIndex] as HTMLLIElement;
            if (activeItem) {
                activeItem.scrollIntoView({block: 'nearest', behavior: 'smooth'});
            }
        }
    }, [activeIndex]);

    const handleSpareSelect = (spare: Spare) => {
        setSearchInput(spare.spareName);
        setShowDropdown(false);
        setActiveIndex(-1);

        onInLineItemChange({
            ...item,
            id: spare._id,
            name: spare.spareName,
            code: spare.spareCode,
            unit: spare.unit?.unit_name ?? '',
            qty: item.qty || 1,
            price: spare.price ?? 0,
            description: spare.description ?? '',
        });
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (!showDropdown || spares.length === 0) return;
        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setActiveIndex(prev => (prev < spares.length - 1 ? prev + 1 : prev));
                break;
            case 'ArrowUp':
                e.preventDefault();
                setActiveIndex(prev => (prev > 0 ? prev - 1 : 0));
                break;
            case 'Enter':
                e.preventDefault();
                if (activeIndex > -1) handleSpareSelect(spares[activeIndex]);
                break;
            case 'Escape':
                setShowDropdown(false);
                break;
        }
    };

    const handleManualChange = (key: keyof SpareItem, value: any) => {
        onInLineItemChange({
            ...item,
            [key]: value,
        });
    };

    return (
        <tr className="bg-white text-gray-950 border-b border-gray-200">
            {/* Product Name Search */}
            <td className="p-3 font-medium">
                <div className="relative w-full" ref={searchRef}>
                    <input
                        type="text"
                        className="p-2 w-full border text-gray-700 text-sm border-gray-200 rounded focus:outline-none focus:ring-2 focus:ring-purple-200"
                        placeholder="Search or type product..."
                        value={searchInput}
                        onChange={e => setSearchInput(e.target.value)}
                        onFocus={() => setShowDropdown(true)}
                        onKeyDown={handleKeyDown}
                    />

                    {showDropdown && (
                        <ul
                            ref={dropdownRef}
                            className="absolute top-full left-0 w-full bg-white border border-gray-200 z-10 max-h-48 overflow-auto rounded-md shadow-lg"
                        >
                            {isLoadingSpares ? (
                                <li className="p-3 text-center text-sm text-gray-500">Loading...</li>
                            ) : spares.length > 0 ? (
                                spares.map((s, index) => (
                                    <li
                                        key={s._id}
                                        className={`p-3 cursor-pointer hover:bg-purple-50 ${index === activeIndex ? 'bg-purple-50' : ''
                                            }`}
                                        onMouseDown={() => handleSpareSelect(s)}
                                    >
                                        <div className="font-medium text-gray-800">{s.spareName}</div>
                                        <div className="text-xs text-gray-500">
                                            {s.spareCode} &middot; {s.price.toFixed(2)}
                                        </div>
                                    </li>
                                ))
                            ) : (
                                <li className="p-3 text-center text-sm text-gray-500">
                                    No results for "{searchInput}"
                                </li>
                            )}
                        </ul>
                    )}
                </div>
            </td>

            {/* Code */}
            <td className="p-3">
                <input
                    type="text"
                    readOnly
                    className="w-28 p-2 border border-gray-200 rounded text-sm text-gray-700 bg-gray-100 focus:outline-none"
                    value={item.code}
                />
            </td>

            {/* Description */}
            <td className="p-3">
                <input
                    type="text"
                    readOnly
                    title={item.description}
                    className="w-40 p-2 border border-gray-200 rounded text-sm text-gray-700 bg-gray-100 focus:outline-none"
                    value={item.description || ''}
                />
            </td>

            {/* Unit */}
            <td className="p-3">
                <input
                    type="text"
                    className="w-20 p-2 border border-gray-200 rounded text-sm text-gray-700 focus:outline-none"
                    value={item.unit}
                    readOnly
                    onChange={e => handleManualChange('unit', e.target.value)}
                />
            </td>

            {/* Quantity */}
            <td className="p-3">
                <input
                    type="number"
                    className="w-20 p-2 border border-gray-200 rounded text-sm text-gray-700 focus:outline-none"
                    value={item.qty}
                    min={1}
                    onWheel={e => e.currentTarget.blur()}
                    onChange={e => handleManualChange('qty', Number(e.target.value))}
                />
            </td>

            <td className="p-3">
                <button
                    onClick={() => onDeleteItem(item)}
                    className="text-red-500 hover:text-red-700 cursor-pointer p-2"
                    title="Delete row"
                >
                    <FaTrash />
                </button>
            </td>
        </tr>
    );
};

export default SpareTableRow;