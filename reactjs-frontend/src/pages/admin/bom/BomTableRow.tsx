import React, {useState, useEffect, useRef} from "react";
import axios from "axios";
import {useSelector} from "react-redux";
import {useDebounce} from "@hooks/useDebounce";
import type {RootState} from "@store/index";
import Constants from "@constants/api";
import {FaTrash} from "react-icons/fa";

interface ProductItem {
    id: string;
    name: string;
    unit: string;
    qty: number;
    rate: number;
    discount: number;
    tax: number;
    amount: number;
    tax_group_id?: string;
    discount_type?: 'Fixed' | 'Percentage';
    discount_value?: number;
    supplierId?: string;     //  ADD THIS
    supplierName?: string;

}
interface Product {
    id: string;
    item_type: string;
    name: string;
    code: string;
    category?: {
        id: string;
        name: string;
    } | null;
    supplier?: {           // Changed from supplierId/supplierName
        id: string;
        name: string;
        email?: string;
        phone?: string;
    } | null;
    unit: {id: string; name: string} | null;
    prices: {selling: number; purchase: number};
    discount: {type: "Fixed" | "Percentage"; value: number} | null;
    tax: {group_id: string; group_name: string; total_rate: number} | null;
}

type Supplier = {
    id: string;
    supplierName: string;
};

interface InvoiceTableRowProps {
    item: ProductItem;
    currencySymbol: string;
    onEditItem: (item: ProductItem) => void;
    onDeleteItem: (item: ProductItem) => void;
    availableItems: ProductItem[];
    onInLineItemChange: (updatedItem: ProductItem) => void;
    addNewProduct: () => void;
    suppliers: Supplier[];
}

const BomTableRow: React.FC<InvoiceTableRowProps> = ({
    item,
    currencySymbol,
    onDeleteItem,
    availableItems,
    onInLineItemChange,
}) => {
    const {token} = useSelector((state: RootState) => state.auth);
    const [searchInput, setSearchInput] = useState<string>(item.name || "");
    const debouncedSearchTerm = useDebounce(searchInput, 700);
    const [products, setProducts] = useState<Product[]>([]);
    const [showDropdown, setShowDropdown] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const searchRef = useRef<HTMLDivElement>(null);
    const dropdownRef = useRef<HTMLUListElement>(null);
    const [isLoadingProducts, setIsLoadingProducts] = useState(false);
    const [_supplierInput, setSupplierInput] = useState("");
    const [_showSupplierDropdown, setShowSupplierDropdown] = useState(false);
    const [_activeSupplierIndex, _setActiveSupplierIndex] = useState(0);

    useEffect(() => {
        setSupplierInput(item.supplierName || "");
    }, [item.supplierName]);

    // Hide dropdown when clicked outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
                setShowDropdown(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // In BomTableRow component:
    useEffect(() => {
        const fetchProducts = async () => {
            try {
                setIsLoadingProducts(true);

                const response = await axios.get(
                    `${Constants.FETCH_PRODUCTS_WITH_SEARCH_URL}?search=${debouncedSearchTerm}`,
                    {headers: {Authorization: `Bearer ${token}`}}
                );
                const rawMaterials = response.data.data
                    .filter((p: Product) => p.category?.name === "Raw Material");
                const availableProducts = rawMaterials.filter((p: Product) => {
                    if (p.id === item.id) {
                        return true;
                    }
                    const isSelectedInOtherRow = availableItems.some(
                        (existingItem: ProductItem) =>
                            existingItem.id === p.id && // Same product ID
                            existingItem.id !== item.id // In a different row
                    );

                    return !isSelectedInOtherRow;
                });
                setProducts(availableProducts);

            } catch (error) {
                console.error("Error fetching products:", error);
                setProducts([]);
            } finally {
                setIsLoadingProducts(false);
            }
        };

        fetchProducts();
    }, [debouncedSearchTerm, token, availableItems, item.id]);


    // Auto scroll active item
    useEffect(() => {
        if (activeIndex > -1 && dropdownRef.current) {
            const activeItem = dropdownRef.current.children[activeIndex] as HTMLLIElement;
            if (activeItem) {
                activeItem.scrollIntoView({block: "nearest", behavior: "smooth"});
            }
        }
    }, [activeIndex]);

    // In BomTableRow.tsx, update handleProductSelect:
    const handleProductSelect = (product: Product) => {
        setSearchInput(product.name);
        setShowDropdown(false);
        setActiveIndex(-1);

        const rate = product.prices?.selling ?? 0;
        const discount = product.discount?.value ?? 0;
        const taxRate = product.tax?.total_rate ?? 0;
        const tax = (rate * taxRate) / 100;
        const amount = rate + tax - discount;

        // Extract supplier data from product.supplier object
        const supplierId = product.supplier?.id || '';
        const supplierName = product.supplier?.name || '';

        // CRITICAL FIX: Update the supplier input state
        setSupplierInput(supplierName);
        setShowSupplierDropdown(false);

        onInLineItemChange({
            ...item,
            id: product.id,
            name: product.name,
            unit: product.unit?.name ?? "",
            qty: 1,
            rate,
            discount,
            tax,
            amount,
            supplierId: supplierId,
            supplierName: supplierName,
            tax_group_id: product.tax?.group_id,
            discount_type: product.discount?.type ?? "Fixed",
            discount_value: product.discount?.value ?? 0,
        });
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (!showDropdown || products.length === 0) return;
        switch (e.key) {
            case "ArrowDown":
                e.preventDefault();
                setActiveIndex((prev) => (prev < products.length - 1 ? prev + 1 : prev));
                break;
            case "ArrowUp":
                e.preventDefault();
                setActiveIndex((prev) => (prev > 0 ? prev - 1 : 0));
                break;
            case "Enter":
                e.preventDefault();
                if (activeIndex > -1) handleProductSelect(products[activeIndex]);
                break;
            case "Escape":
                setShowDropdown(false);
                break;
        }
    };

    const handleManualChange = (key: keyof ProductItem, value: any) => {
        const updated = {
            ...item,  // Start with current item
            [key]: value,
        };
        // Auto recalc total if qty or rate changed
        if (key === "qty" || key === "rate") {
            updated.amount = updated.qty * updated.rate;
        }
        onInLineItemChange(updated);  // This should update only this row
    };


    return (
        <tr className="bg-white text-gray-950 border-b border-gray-200">
            {/* Product Name Search/Manual */}
            <td className="p-3 font-medium">
                <div className="relative w-full" ref={searchRef}>
                    <input
                        type="text"
                        className="p-2 w-full border text-gray-700 text-sm border-gray-200 rounded focus:outline-none focus:ring-2 focus:ring-purple-200"
                        placeholder="Search or type product..."
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)} 
                        onFocus={() => setShowDropdown(true)}
                        onKeyDown={handleKeyDown}
                    />

                    {showDropdown && (
                        <ul
                            ref={dropdownRef}
                            className="absolute top-full left-0 w-full bg-white border border-gray-200 z-10 max-h-48 overflow-auto rounded-md shadow-lg"
                        >
                            {isLoadingProducts ? (
                                <li className="p-3 text-center text-sm text-gray-500">Loading...</li>
                            ) : products.length > 0 ? (
                                products.map((p, index) => (
                                    <li
                                        key={p.id}
                                        className={`p-3 cursor-pointer hover:bg-purple-50 ${index === activeIndex ? "bg-purple-50" : ""
                                            }`}
                                        onMouseDown={() => handleProductSelect(p)}
                                    >
                                        <div className="font-medium text-gray-800">{p.name}</div>
                                        <div className="text-xs text-gray-500">
                                            Rate: {currencySymbol}
                                            {p.prices.selling.toFixed(2)}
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

            {/* Unit */}
            <td className="p-3">
                <input
                    type="text"
                    className="w-20 p-2 border border-gray-200 rounded text-sm text-gray-700 focus:outline-none"
                    value={item.unit}
                    onChange={(e) => handleManualChange("unit", e.target.value)}
                />
            </td>


            {/* Quantity */}
            <td className="p-3">
                <input
                    type="number"
                    className="w-20 p-2 border border-gray-200 rounded text-sm text-gray-700 focus:outline-none"
                    // min="1"
                    value={item.qty}
                     onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => handleManualChange("qty", Number(e.target.value))}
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

        </tr >
    );
};

export default BomTableRow;
