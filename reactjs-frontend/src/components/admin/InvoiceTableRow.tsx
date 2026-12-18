import React, {useState, useEffect, useRef} from "react";
import axios from "axios";
import {useSelector} from "react-redux";
import {Edit, PlusCircle, Trash2, TriangleAlert} from "lucide-react";
import {useDebounce} from "@hooks/useDebounce";
import type {RootState} from "@store/index";
import Constants from "@constants/api";
import {useCurrencyFormatter} from "@hooks/useCurrencyFormatter";
// import type {BOM} from "@pages/admin/bom/Bom";

interface ProductItem {
    id: string;
    name: string;
    unit: string;
    qty: number;
    rate: number;
    discount: number;
    tax: number;
    amount: number;
    code?: string;
    hsn_number?: string;
    tax_group_id?: string;
    discount_type?: 'Fixed' | 'Percentage';
    discount_value?: number;
    bom?: string;  // BOM ID
    mrin?: string;
    productId?: string;
    work_flow_chart?: string;  // Workflow ID

    currencyId?: string; // Sale order
    currencySymbol?: string; // Sale order

    maximumQty?: number;
}

interface Product {
    id: string;
    item_type: string;
    name: string;
    code?: string;
    hsn_number?: string;
    category: {id: string; name: string;} | null;
    unit: {id: string; name: string;} | null;
    prices: {selling: number; purchase: number | null;};
    discount: {type: "Fixed" | "Percentage"; value: number;} | null;
    tax: {group_id: string; group_name: string; total_rate: number;} | null;

    maximumQty?: number;
}

// Tax group interface for dropdown
interface TaxGroup {
    _id: string;
    tax_name: string;
    total_tax_rate: number;
    tax_rates: {
        _id: string;
        tax_name: string;
        tax_rate: number;
    }[];
}

interface RawMaterial {
    material_id: string;   // Product ObjectId
    quantity: number;
    supplier?: string;     // User ObjectId
}

interface BOM {
    _id: string;
    bom_id: number;
    final_good: string;    // Product ObjectId
    raw_materials: RawMaterial[];
    createdAt?: string;
    updatedAt?: string;
}

interface ProcessStep {
    step: string;
}

interface Workflow {
    _id: string;
    final_good: string;     // Product ObjectId
    product_code: string;
    process_steps: ProcessStep[];
    createdAt?: string;
    updatedAt?: string;
}

interface InvoiceTableRowProps {
    page: string; // This determines whether to show tax dropdown
    item: ProductItem;
    currencySymbol: string;
    mrinData?: any;
    onEditItem: (item: ProductItem) => void;
    onDeleteItem: (item: ProductItem) => void;
    availableItems: ProductItem[];
    onInLineItemChange: (updatedItem: ProductItem) => void;
    addNewProduct: () => void;
    onBomWorkflowFetched?: (productId: string, bom: BOM | null, workflow: Workflow | null) => void;

    // New props for tax functionality
    taxes?: TaxGroup[]; // Tax groups for dropdown
    onTaxChange?: (itemId: string, taxGroupId: string) => void; // Tax change handler
    showTaxDropdown?: boolean; // Override to force show/hide tax dropdown

    currentTaxGroupId?: string;

    onQuantityExceeded?: (productName: string, maxQty: number, requestedQty: number) => void; // Callback for quantity exceeded
}

// Pages that should show tax dropdown
const PAGES_WITH_TAX = ['sale order', 'quotation', 'invoice', 'purchase order', 'purchase'];

const InvoiceTableRow: React.FC<InvoiceTableRowProps> = ({
    item,
    currencySymbol,
    page,
    onEditItem,
    onDeleteItem,
    availableItems,
    onInLineItemChange,
    addNewProduct,
    onBomWorkflowFetched,
    taxes = [],
    mrinData = null,
    onTaxChange,
    showTaxDropdown,
    currentTaxGroupId,
    onQuantityExceeded,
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
    const [expanded, setExpanded] = useState(false);
    const [_mrinSearch, setMrinSearch] = useState<string>('');
    const [_showMrinDropdown, setShowMrinDropdown] = useState(false);
    const mrinRef = useRef<HTMLDivElement>(null);

    const [quantityError, setQuantityError] = useState<string>(''); // State for quantity error message

    const {format} = useCurrencyFormatter();

    const [filterProduct, setFilterProduct] = useState<string>('Final Goods')

    const shouldShowTaxDropdown =
        showTaxDropdown !== undefined
            ? showTaxDropdown
            : PAGES_WITH_TAX.includes((page ?? '').toLowerCase());

    // Check if quantity validation is needed (for purchase orders)
    const shouldValidateQuantity = page === 'purchase order' || page === 'purchase';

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

    useEffect(() => {
        setSearchInput(item.name);
    }, [item.name]);

    // Fetch products by search
    useEffect(() => {
        const fetchProducts = async () => {
            try {
                setIsLoadingProducts(true);

                // const bomApproved = page.toLowerCase() !== "invoice" && page.toLowerCase() !== "purchase order";
                const bomApproved = page.toLowerCase() === "sale order";
                console.log("bom Approved", bomApproved)

                const response = await axios.get(
                    `${Constants.FETCH_PRODUCTS_WITH_SEARCH_URL}?search=${debouncedSearchTerm}&bomApproved=${bomApproved}`,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    }
                );

                if (page === "purchase order" || page === "purchase") {
                    setFilterProduct("Raw Material");
                }

                const availableProducts = response.data.data.filter((p: Product) => {
                    const isCategoryMatch = p.category?.name === filterProduct;

                    const isSelectedElsewhere = availableItems.some(
                        (selectedItem: ProductItem) => {
                            if (selectedItem.id === item.id) return false;

                            return (
                                selectedItem.productId === p.id ||
                                selectedItem.id === p.id
                            );
                        }
                    );

                    return isCategoryMatch && !isSelectedElsewhere;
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
    }, [debouncedSearchTerm, token, availableItems, page, filterProduct]);

    // Auto scroll active item
    useEffect(() => {
        if (activeIndex > -1 && dropdownRef.current) {
            const activeItem = dropdownRef.current.children[activeIndex] as HTMLLIElement;
            if (activeItem) {
                activeItem.scrollIntoView({block: "nearest", behavior: "smooth"});
            }
        }
    }, [activeIndex]);

    // Validate quantity against maximum limit
    const validateQuantity = (quantity: number, productMaximumQty?: number): boolean => {
        if (shouldValidateQuantity && productMaximumQty && quantity > productMaximumQty) {
            setQuantityError(`Quantity (${quantity}) exceeds maximum limit of ${productMaximumQty}`);
            if (onQuantityExceeded) {
                onQuantityExceeded(item.name, productMaximumQty, quantity);
            }
            return false;
        }
        setQuantityError('');
        return true;
    };

    // Select product
    const handleProductSelect = async (product: Product) => {
        setSearchInput(product.name);
        setShowDropdown(false);
        setActiveIndex(-1);

        const rate = product.prices?.selling ?? 0;
        const discount = product.discount?.value ?? 0;

        const initialQty = 1;

        // Validate quantity for purchase orders
        if (shouldValidateQuantity && product.maximumQty && initialQty > product.maximumQty) {
            setQuantityError(`Quantity (${initialQty}) exceeds maximum limit of ${product.maximumQty}`);
            if (onQuantityExceeded) {
                onQuantityExceeded(product.name, product.maximumQty, initialQty);
            }
            return; // Don't add the product if quantity exceeds limit
        }

        // Just pass the product data without tax
        onInLineItemChange({
            ...item,
            id: product.id,
            productId: product.id,
            name: product.name,
            unit: product.unit?.name ?? "",
            code: product.code,
            hsn_number: product.hsn_number || "",
            qty: 1,
            rate,
            amount: rate - discount, // Amount without tax initially
            discount,
            tax: 0, // Tax will be applied by parent
            // Don't set tax_group_id from product
            discount_type: product.discount?.type || "Fixed",
            discount_value: product.discount?.value,
            maximumQty: product.maximumQty, // Store maximum quantity in item
        });

        // Auto-expand if there's BOM or workflow
        if (product.item_type === 'finished' || product.item_type === 'semi-finished') {
            setExpanded(true);
        }

        try {
            // Get data for BOM and WorkFlow
            const response = await axios.get(
                `${Constants.GET_BOM_AND_WORKFLOW_QUOTATION}/${product.id}`,
                {headers: {Authorization: `Bearer ${token}`}}
            );

            const {bom, workflow} = response.data.data;
            console.log("BOM & Workflow", {bom, workflow});

            // Send data to parent component
            if (onBomWorkflowFetched) {
                onBomWorkflowFetched(product.id, bom, workflow);
            }
        } catch (error) {
            console.error("Error fetching BOM & Workflow:", error);
            if (onBomWorkflowFetched) {
                onBomWorkflowFetched(product.id, null, null);
            }
        }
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
            ...item,
            [key]: value,
        };

        // Validate quantity change
        if (key === "qty") {
            const newQuantity = Number(value);
            const isValid = validateQuantity(newQuantity, item.maximumQty);
            if (!isValid) {
                return; // Don't update if quantity exceeds limit
            }
        }

        // Auto recalc total if qty or rate changed
        if (key === "qty" || key === "rate") {
            updated.amount = updated.qty * updated.rate;

            // Recalculate tax if applicable
            if (shouldShowTaxDropdown && item.tax_group_id) {
                const selectedTaxGroup = taxes.find(t => t._id === item.tax_group_id);
                const taxRate = selectedTaxGroup?.total_tax_rate || 0;
                const taxPerUnit = (updated.rate * taxRate) / 100;
                updated.tax = taxPerUnit * updated.qty;
                updated.amount = (updated.qty * updated.rate) - (updated.discount || 0) + updated.tax;
            }
        }

        onInLineItemChange(updated);
    };

    // Handle tax change
    const handleTaxChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const taxGroupId = e.target.value;

        if (onTaxChange) {
            // Pass both item ID and tax group ID (empty string for "No Tax")
            onTaxChange(item.id, taxGroupId);
        } else {
            // Default tax calculation if no external handler provided
            let totalTax = 0;
            let newAmount = (item.qty * item.rate) - (item.discount || 0);

            if (taxGroupId) {
                const selectedTaxGroup = taxes.find(t => t._id === taxGroupId);
                if (selectedTaxGroup) {
                    const taxRate = selectedTaxGroup.total_tax_rate || 0;
                    const taxPerUnit = (item.rate * taxRate) / 100;
                    totalTax = taxPerUnit * item.qty;
                    newAmount = (item.qty * item.rate) - (item.discount || 0) + totalTax;
                }
            }

            onInLineItemChange({
                ...item,
                tax_group_id: taxGroupId || undefined,
                tax: totalTax,
                amount: newAmount
            });
        }
    };

    // Determine column count for colspan
    const getColSpan = () => {
        let baseCols = 7; // Product, Unit, Qty, Rate, Discount, Amount, Actions
        if (shouldShowTaxDropdown) {
            baseCols += 1; // Add tax column
        }
        return baseCols;
    };


    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (mrinRef.current && !mrinRef.current.contains(event.target as Node)) {
                setShowMrinDropdown(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [])

    // handle Mrin selection

    // const handleMrinSelect = async (m: any) => {
    //     setMrinSearch(m.mrinNumber);
    //     setShowMrinDropdown(false);

    //     try {
    //         // Fetch full product details using finalGood id
    //         const response = await axios.get(
    //             `${Constants.FETCH_PRODUCTS_WITH_SEARCH_URL}?search=${m.finalGood?.name}`,
    //             { headers: { Authorization: `Bearer ${token}` } }
    //         );

    //         const matchedProduct = response.data.data.find(
    //             (p: Product) => p.id === m.finalGood?.id
    //         );

    //         if (matchedProduct) {
    //             const rate = matchedProduct.prices?.selling ?? 0;
    //             const qty = m.shopOrderQty;
    //             const discount = matchedProduct.discount?.value ?? 0;

    //             // Validate quantity for purchase orders
    //             if (shouldValidateQuantity && matchedProduct.maximumQty && qty > matchedProduct.maximumQty) {
    //                 setQuantityError(`Quantity (${qty}) exceeds maximum limit of ${matchedProduct.maximumQty}`);
    //                 if (onQuantityExceeded) {
    //                     onQuantityExceeded(matchedProduct.name, matchedProduct.maximumQty, qty);
    //                 }
    //                 return; // Don't add the product if quantity exceeds limit
    //             }

    //             onInLineItemChange({
    //                 ...item,
    //                 id: item.id,  // keep original row id, don't replace with product id
    //                 productId: matchedProduct.id,
    //                 name: matchedProduct.name,
    //                 unit: matchedProduct.unit?.name ?? '',
    //                 code: matchedProduct.code ?? '',
    //                 hsn_number: matchedProduct.hsn_number ?? '',
    //                 qty: qty, // shopOrderQty
    //                 rate: rate,
    //                 discount: discount,
    //                 tax: 0,
    //                 amount: (rate * qty) - discount,
    //                 discount_type: matchedProduct.discount?.type || 'Fixed',
    //                 discount_value: matchedProduct.discount?.value ?? 0,
    //                 mrin: m.id,
    //                 maximumQty: matchedProduct.maximumQty, // Store maximum quantity
    //             });
    //         }
    //     } catch (error) {
    //         console.error('Error fetching product for MRIN:', error);
    //     }
    // };


    useEffect(() => {
        if (item.mrin && mrinData) {
            const found = mrinData.find((m: any) => m.id === item.mrin);
            if (found) {
                setMrinSearch(found.mrinNumber);
            }
        }
    }, [item.mrin, mrinData]);


    return (
        <>
            <tr className="bg-white text-gray-950 border-b border-gray-200">
                {/* {page === 'invoice' && ( */}
                {/* <td className="p-3 font-medium"> */}
                {/* <div className="relative w-full" ref={mrinRef}> */}
                {/* <input
                                type="text"
                                className="p-2 w-full border text-gray-700 text-sm border-gray-200 rounded focus:outline-none focus:ring-2 focus:ring-purple-200"
                                placeholder="Search MRIN..."
                                value={mrinSearch}
                                onChange={(e) => setMrinSearch(e.target.value)}
                                onFocus={() => setShowMrinDropdown(true)}
                            /> */}

                {/* {showMrinDropdown && (
                                <ul className="absolute top-full left-0 w-full bg-white border border-gray-200 z-10 max-h-48 overflow-auto rounded-md shadow-lg">
                                    {mrinData && mrinData.length > 0 ? (
                                        mrinData
                                            .filter((m: any) =>
                                                String(m.mrinNumber).toLowerCase().includes(mrinSearch.toLowerCase()) &&
                                                !availableItems.some(i => i.mrin === m.id && i.id !== item.id) //  exclude already selected, but allow current row
                                            )
                                            .map((m: any) => (
                                                <li
                                                    key={m.id}
                                                    className="p-3 cursor-pointer hover:bg-purple-50 text-sm text-gray-700"
                                                    onMouseDown={() => handleMrinSelect(m)}
                                                >
                                                    <div className="font-medium text-gray-800">
                                                        {m.mrinNumber} - {m.shopOrderQty}
                                                    </div>
                                                   
                                                </li>
                                            ))
                                    ) : (
                                        <li className="p-3 text-center text-sm text-gray-500">
                                            {mrinData === null ? 'Select a Sale Order first' : 'No MRIN found'}
                                        </li>
                                    )}
                                </ul>
                            )} */}
                {/* </div> */}
                {/* </td> */}
                {/* )} */}
                {/* Product Name Search/Manual */}
                <td className="p-3 font-medium">
                    <div className="relative w-full" ref={searchRef}>
                        <input
                            type="text"
                            className="p-2 w-full border text-gray-700 text-sm border-gray-200 rounded focus:outline-none focus:ring-2 focus:ring-purple-200"
                            placeholder="Search or type product..."
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)} // only local state
                            onBlur={() => handleManualChange("name", searchInput)} // update parent on blur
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
                                                {shouldShowTaxDropdown && p.tax && ` | Tax: ${p.tax.total_rate}%`}
                                            </div>
                                        </li>
                                    ))
                                ) : (
                                    <li className="p-3 text-center text-sm text-gray-500">
                                        No results for "{searchInput}"
                                    </li>
                                )}

                                <li
                                    className="p-3 border-t border-gray-200 cursor-pointer hover:bg-purple-50 text-purple-600 font-semibold flex items-center"
                                    onMouseDown={(e) => {
                                        e.preventDefault();
                                        addNewProduct();
                                    }}
                                >
                                    <PlusCircle size={16} className="mr-2" />
                                    Add New Item
                                </li>
                            </ul>
                        )}
                    </div>
                </td>

                {/* Code */}
                <td className="p-3">
                    <input
                        type="text"
                        className="w-28 p-2 border border-gray-200 rounded text-sm text-gray-700 focus:outline-none"
                        value={item.code}
                        // onChange={(e) => handleManualChange("hsn_number", e.target.value)}
                        readOnly
                    />
                </td>

                {/* HSN Code */}
                <td className="p-3">
                    <input
                        type="text"
                        className="w-28 p-2 border border-gray-200 rounded text-sm text-gray-700 focus:outline-none"
                        value={item.hsn_number}
                        // onChange={(e) => handleManualChange("hsn_number", e.target.value)}
                        readOnly
                    />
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
                        className={`w-20 p-2 border rounded text-sm text-gray-700 focus:outline-none ${quantityError ? 'border-red-500' : 'border-gray-200'}`}
                        min="0"
                        step="1"
                        value={item.qty}
                        onChange={(e) => handleManualChange("qty", Number(e.target.value))}
                        onWheel={(e) => (e.target as HTMLInputElement).blur()}
                    />
                </td>

                {/* Rate */}
                <td className="p-3">
                    <div className="flex items-center">
                        <span className="mr-1 text-gray-500">{currencySymbol}</span>
                        <input
                            type="text"
                            className="w-24 p-2 border border-gray-200 rounded text-sm text-gray-700 focus:outline-none"
                            min="0"
                            value={format(item.rate)}
                            // onChange={(e) => handleManualChange("rate", Number(e.target.value))}
                            readOnly
                        />
                    </div>
                </td>

                {/* Discount */}
                <td className="text-md text-gray-700 text-center">
                    {item.discount > 0 ? (
                        <span>{item.discount} </span>
                    ) : (
                        <span>0</span>
                    )}
                </td>

                {/* Tax Column - Conditional */}
                <td className="p-3 text-sm">
                    {shouldShowTaxDropdown ? (
                        <select
                            value={currentTaxGroupId || item.tax_group_id || ''}
                            onChange={handleTaxChange}
                            className="p-2 border border-gray-200 rounded text-gray-700 focus:outline-none min-w-25"
                        >
                            <option value="">No Tax</option>
                            {taxes.map((tax) => (
                                <option key={tax._id} value={tax._id}>
                                    {tax.tax_name} ({tax.total_tax_rate}%)
                                </option>
                            ))}
                        </select>
                    ) : (
                        <span className="text-gray-700 font-medium">
                            0
                        </span>
                    )}
                </td>

                {/* Amount */}
                <td className="p-3 font-semibold text-gray-800">
                    {currencySymbol}{format(item.amount)}
                </td>

                {/* Actions */}
                <td className="p-3">
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            aria-label="Edit item"
                            className="text-gray-600 hover:text-purple-600 transition-colors"
                        >
                            <Edit size={16} />
                        </button>
                        <button
                            type="button"
                            onClick={() => onDeleteItem(item)}
                            aria-label="Remove item"
                            className="text-red-500 hover:text-red-600 transition-colors"
                        >
                            <Trash2 size={16} />
                        </button>
                        {/* {(item.bom || item.work_flow_chart) && (
                            <button
                                type="button"
                                onClick={() => setExpanded(!expanded)}
                                className="text-gray-500 hover:text-gray-700 transition-colors"
                                title={expanded ? "Hide details" : "Show details"}
                            >
                                {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                            </button>
                        )} */}
                    </div>
                </td>
            </tr>

            <tr>
                <td className="pl-3" colSpan={3}>
                    {quantityError && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-1 text-xs font-medium text-red-600 leading-none">
                            <TriangleAlert size={12} className="shrink-0" />
                            <span>{quantityError}</span>
                        </span>
                    )}
                </td>
            </tr>

            {/* Expanded BOM/Workflow Row */}
            {expanded && (item.bom || item.work_flow_chart) && (
                <tr className="bg-gray-50">
                    <td colSpan={getColSpan()} className="p-4">
                        <div className="text-sm text-gray-600">
                            <span className="font-semibold">Product Details:</span>
                            {item.bom && <span className="ml-2">BOM: {item.bom}</span>}
                            {item.work_flow_chart && <span className="ml-2">Workflow: {item.work_flow_chart}</span>}
                        </div>
                    </td>
                </tr>
            )}
        </>
    );
};

export default InvoiceTableRow;