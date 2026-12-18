import type {FC} from "react";
import {useEffect, useRef, useState} from "react";
import {createPortal} from "react-dom";
import type {RootState} from "@store/index";
import {useSelector} from "react-redux";
import {toast} from "react-toastify";
import {useNavigate} from "react-router-dom";
import axios from "axios";
import Constants from "@constants/api";
import UserSelect, {type UserOption} from "@components/admin/UserSelect";

interface Row {
    woDate: string;
    partDescription: string;
    productId: string;
    shopOrderNo: string;
    returnQty: number,
    uom: string;
    packingCondition: string,
    remarks: string;

    // Add search input states to each row
    searchInput: string;
    customerSearchInput: string;
    mrinSearchInput: string;
};

interface Product {
    id: string;
    item_type: string;
    name: string;
    code?: string;
    productId: string;
    wip?: number;
    hsn_number?: string;
    lastMRIN?: {
        _id?: string;
        mrinNumber?: string;
    }
    category: {id: string; name: string;} | null;
    unit: string | null;
    prices: {selling: number; purchase: number | null;};
}

// Dynamic dropdown
interface DropdownItem {
    id: string;
    label: string;
    value?: any;
}

interface SearchDropdownProps {
    items: DropdownItem[];
    loading: boolean;
    position: {top: number; left: number; width: number};
    show: boolean;
    onSelect: (item: DropdownItem) => void;
    dropdownRef: React.RefObject<HTMLUListElement | null>;
}

const SearchDropdown: FC<SearchDropdownProps> = ({
    items,
    loading,
    position,
    show,
    onSelect,
    dropdownRef
}) => {
    if (!show) return null;

    return createPortal(
        <ul
            ref={dropdownRef}
            className="bg-white border border-gray-200 z-9999 max-h-48 overflow-auto rounded-md shadow-lg"
            style={{
                position: "absolute",
                top: position.top,
                left: position.left,
                width: position.width
            }}
        >
            {loading ? (
                <li className="p-3 text-center text-sm text-gray-500">
                    Loading...
                </li>
            ) : items.length > 0 ? (
                items.map((item) => (
                    <li
                        key={item.id}
                        onMouseDown={() => onSelect(item)}
                        className="p-2 cursor-pointer border-b last:border-0 hover:bg-gray-50"
                    >
                        {item.label}
                    </li>
                ))
            ) : (
                <li className="p-3 text-center text-sm text-gray-500">
                    No results
                </li>
            )}
        </ul>,
        document.body
    );
};

const PgrnCreate: FC = () => {
    const navigate = useNavigate();
    const {token, user} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    // Refs for handling clicks outside and positioning
    const searchRef = useRef<HTMLDivElement>(null);
    const dropdownRef = useRef<HTMLUListElement | null>(null);

    // State for debounced search terms (global for API calls)
    const [debouncedSearchTerm, setDebouncedSearchTerm] = useState<string>("");
    // State for dropdown visibility and active item
    const [showDropdown, setShowDropdown] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const [currentRowIndex, setCurrentRowIndex] = useState<number>(0);
    const [products, setProducts] = useState<Product[]>([]);
    const [isLoadingProducts, setIsLoadingProducts] = useState(false);
    const [pgrnNumber, setPgrnNumber] = useState("")

    const [dropdownPosition, setDropdownPosition] = useState({top: 0, left: 0, width: 0});
    const [rows, setRows] = useState<Row[]>([
        {
            woDate: new Date().toISOString().split("T")[0],
            partDescription: "",
            productId: "",
            shopOrderNo: "",
            returnQty: 0,
            uom: "",
            packingCondition: '',
            remarks: "",
            searchInput: "",
            customerSearchInput: "",
            mrinSearchInput: ""
        }
    ]);
    const [pgrnDate, setpgrnDate] = useState(new Date().toISOString().split("T")[0]);

    const [createdById, setCreatedById] = useState("");
    const [selectedUser, setSelectedUser] = useState<UserOption | null>(null);

    //Fetch Pgrn Number
    useEffect(() => {
        const fetchNextId = async () => {
            const res = await axios.get(`${Constants.GET_NEXT_DOC_ID}/PGR`,
                {
                    headers: {'Authorization': `Bearer ${token}`}
                }
            );
            setPgrnNumber(res.data.data.id);
        };
        fetchNextId();
    }, [token]);


    // Update dropdown position
    const updateDropdownPosition = () => {
        if (searchRef.current) {
            const rect = searchRef.current.getBoundingClientRect();
            setDropdownPosition({
                top: rect.bottom + window.scrollY,
                left: rect.left + window.scrollX,
                width: rect.width
            });
        }
    };

    // Handle window scroll to update dropdown position
    useEffect(() => {
        const handleScroll = () => {
            if (showDropdown) {
                updateDropdownPosition();
            }
        };

        window.addEventListener('scroll', handleScroll, true);
        return () => window.removeEventListener('scroll', handleScroll, true);
    }, [showDropdown]);

    // Handle window resize to update dropdown position
    useEffect(() => {
        const handleResize = () => {
            if (showDropdown) {
                updateDropdownPosition();
            }
        };

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, [showDropdown]);



    // Hide dropdown when clicked outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;

            if (
                searchRef.current &&
                !searchRef.current.contains(target) &&
                dropdownRef.current &&
                !dropdownRef.current.contains(target)
            ) {
                setShowDropdown(false);
            }

        };

        document.addEventListener("mousedown", handleClickOutside);

        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);



    // Auto scroll active item
    useEffect(() => {
        if (activeIndex > -1 && dropdownRef.current) {
            const activeItem = dropdownRef.current.children[activeIndex] as HTMLLIElement;
            if (activeItem) {
                activeItem.scrollIntoView({block: "nearest", behavior: "smooth"});
            }
        }
    }, [activeIndex]);



    // Debounce search terms for API calls
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearchTerm(rows[currentRowIndex]?.searchInput || "");
        }, 700);

        return () => clearTimeout(timer);
    }, [rows, currentRowIndex]);



    // Fetch products on search
    useEffect(() => {
        const fetchProducts = async () => {
            if (debouncedSearchTerm === undefined) return;

            try {
                setIsLoadingProducts(true);
                const response = await axios.get(
                    `${Constants.GET_PRODUCT_PGRN}?search=${debouncedSearchTerm || ""}`,
                    {headers: {Authorization: `Bearer ${token}`}}
                );


                setProducts(response.data.data);
            } catch (error) {
                console.error("Error fetching products:", error);
                setProducts([]);
            } finally {
                setIsLoadingProducts(false);
            }
        };

        fetchProducts();

    }, [debouncedSearchTerm, token]);

    console.log("products", products)

    const handleProductSelect = (product: Product) => {
        console.log('ID', product)
        const updated = [...rows];

        updated[currentRowIndex].productId = product.productId;
        updated[currentRowIndex].partDescription = product.name;
        updated[currentRowIndex].uom = product.unit || "";
        updated[currentRowIndex].searchInput = product.name;
        updated[currentRowIndex].returnQty = product?.wip || 0;
        updated[currentRowIndex].shopOrderNo = product?.lastMRIN?.mrinNumber || "";

        setRows(updated);
        setShowDropdown(false);
        setActiveIndex(-1);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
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
                if (activeIndex >= 0 && products[activeIndex]) {
                    handleProductSelect(products[activeIndex]);
                }
                break;
            case "Escape":
                setShowDropdown(false);
                break;
        }
    };

    const handleSearchFocus = (rowIndex: number) => {
        setCurrentRowIndex(rowIndex);
        updateDropdownPosition();
        setShowDropdown(true);
    };

    const handleSearchChange = (rowIndex: number, value: string) => {
        const updated = [...rows];
        updated[rowIndex].searchInput = value;
        setRows(updated);
        setCurrentRowIndex(rowIndex);
        setShowDropdown(true);
    };

    // Handle user selection change
    const handleUserChange = (selectedOption: UserOption | null) => {
        setSelectedUser(selectedOption);
        setCreatedById(selectedOption?.id || user?.id || user?._id || '');
    };

    useEffect(() => {
        if (user && !selectedUser) {
            const currentUser: UserOption = {
                id: user._id || user.id,
                firstName: user.firstName || '',
                lastName: user.lastName || '',
            };
            setSelectedUser(currentUser);
            setCreatedById(user._id || user.id)
        }
    }, [user]);

    const addRow = () => {
        setRows([
            ...rows,
            {
                woDate: new Date().toISOString().split("T")[0],
                partDescription: "",
                productId: "",
                shopOrderNo: "",
                returnQty: 0,
                uom: "",
                packingCondition: '',
                remarks: "",
                searchInput: "",
                customerSearchInput: "",
                mrinSearchInput: ""
            }
        ]);
    };

    const removeRow = (index: number) => {
        if (rows.length > 1) {
            const updated = rows.filter((_, i) => i !== index);
            setRows(updated);
        } else {
            toast.warning("At least one row is required");
        }
    };

    const handleChange = (
        index: number,
        field: keyof Row,
        value: string | number
    ) => {
        const updated = [...rows];

        // update field
        (updated[index] as any)[field] = value;

        // auto calculate total
        setRows(updated);
    };

    const handleSave = async () => {

        const invalidRow = rows.find(
            (row) => !row.shopOrderNo || row.shopOrderNo.trim() === ""
        );

        if (invalidRow) {
            toast.warning("No MRIN found for one or more selected products.");
            return;
        }
        const payload = {
            pgrnDate: pgrnDate,
            items: rows.map(row => ({
                woDate: row.woDate,
                partDescription: row.partDescription,
                productId: row.productId,
                shopOrderNo: row.shopOrderNo,
                returnQty: row.returnQty,
                uom: row.uom,
                remarks: row.remarks,
            })),
            createdById: createdById
        };

        try {
            await axios.post(
                Constants.CREATE_PGRN,
                payload,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            toast.success("Excess Issue Saved Successfully!");
            navigate("/admin/pgrn-list");

        } catch (error) {
            console.error(error);
            toast.error("Failed to save excess issue");
        }
    };

    const handleCancel = () => {
        navigate('/admin/pgrn-list');
    };

    return (
        <div className="space-y-4">

            <div className="border border-collapse">
                {/* Header */}
                <div className="flex justify-between items-center">
                    <div>
                        {systemSettings?.company.siteLogo && (
                            <img src={systemSettings.company.siteLogo} alt="Company Logo" className='w-44 h-auto' />
                        )}
                    </div>

                    <h1 className="text-xl font-bold">PRODUCTION GOODS RETURN NOTE</h1>

                    <div className="border-l text-sm">
                        <div className="p-2">
                            <label className="font-semibold">PGRN NO: </label>
                            <input
                                value={pgrnNumber}
                                readOnly
                                className="px-2 focus:outline-0"
                            />
                        </div>
                        <div className="p-2 border-t">
                            <label className="font-semibold">DATE: </label>
                            <input
                                type="date"
                                value={pgrnDate}
                                onChange={(e) => setpgrnDate(e.target.value)}
                                className="px-2 focus:outline-0 uppercase"
                            />
                        </div>
                    </div>
                </div>

                <div className="border-t">&nbsp;</div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="w-full border text-[10px]">
                        <thead className="bg-gray-100">
                            <tr className="uppercase text-center">
                                <td className="border font-bold p-2">#</td>
                                <td className="border font-bold p-2 w-14">W/O Date</td>
                                <td className="border font-bold p-2 w-36">Part Description</td>
                                <td className="border font-bold p-2">Shop Order</td>
                                <td className="border font-bold p-2">RETURN Qty</td>
                                <td className="border font-bold p-2">UOM</td>
                                <td className="border font-bold p-2">ENSURE THE PACKING CONDITION</td>
                                <td className="border font-bold p-2">Remarks</td>
                                <td className="border font-bold p-2">Action</td>
                            </tr>
                        </thead>

                        <tbody className="text-xs">
                            {rows.map((row, index) => (
                                <tr key={index}>
                                    <td className="border p-2 text-center">{index + 1}</td>

                                    <td className="border">
                                        <input
                                            type="date"
                                            value={row.woDate}
                                            onChange={(e) =>
                                                handleChange(index, "woDate", e.target.value)
                                            }
                                            className="p-2 focus:outline-0 uppercase w-full"
                                        />
                                    </td>

                                    <td className="border">
                                        <div ref={searchRef}>
                                            <input
                                                value={row.searchInput}
                                                onChange={(e) => handleSearchChange(index, e.target.value)}
                                                onFocus={() => handleSearchFocus(index)}
                                                onKeyDown={handleKeyDown}
                                                className="w-full p-2 focus:outline-0"
                                                placeholder="Search product..."
                                            />
                                        </div>

                                        <SearchDropdown
                                            items={products
                                                .filter(p =>
                                                    // Exclude products already selected in other rows
                                                    !rows.some((row, i) => i !== index && row.productId === p.productId)
                                                )
                                                .map(p => ({id: p.id, label: p.name}))}
                                            loading={isLoadingProducts}
                                            position={dropdownPosition}
                                            show={showDropdown && currentRowIndex === index}
                                            onSelect={(item) => {
                                                const product = products.find(p => p.id === item.id)!;
                                                handleProductSelect(product);
                                            }}
                                            dropdownRef={dropdownRef}
                                        />
                                    </td>


                                    <td className="border">
                                        <input
                                            type="text"
                                            value={row.shopOrderNo}
                                            onChange={(e) =>
                                                handleChange(index, "shopOrderNo", e.target.value)
                                            }
                                            readOnly
                                            onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                            className="w-full p-2 focus:outline-0"
                                        />
                                    </td>


                                    <td className="border">
                                        <input
                                            type="number"
                                            value={row.returnQty}
                                            onChange={(e) =>
                                                handleChange(index, "returnQty", Number(e.target.value))
                                            }
                                            onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                            min="0"
                                            readOnly
                                            step="any"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            value={row.uom}
                                            onChange={(e) =>
                                                handleChange(index, "uom", e.target.value)
                                            }
                                            readOnly
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                        />
                                    </td>


                                    <td className="border">
                                        <input
                                            value={row.packingCondition}
                                            onChange={(e) =>
                                                handleChange(index, "packingCondition", e.target.value)
                                            }
                                            className="w-full p-2 focus:outline-0"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            value={row.remarks}
                                            onChange={(e) =>
                                                handleChange(index, "remarks", e.target.value)
                                            }
                                            className="w-full p-2 focus:outline-0"
                                        />
                                    </td>


                                    <td className="border text-center">
                                        <button
                                            onClick={() => removeRow(index)}
                                            className="text-red-500 hover:text-red-700 font-semibold"
                                        >
                                            Delete
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Add Row */}
                <div className="flex justify-end">
                    <button
                        onClick={addRow}
                        className="mt-2 text-blue-600 hover:text-blue-800 text-sm font-semibold p-2 rounded"
                    >
                        + Add Row
                    </button>
                </div>

                {/* Footer */}
                {/* <div className="grid grid-cols-3 gap-6 mt-10 text-center font-semibold">
                    <p className="border-t pt-2">Prepared By</p>
                    <p className="border-t pt-2">Reviewed By</p>
                    <p className="border-t pt-2">Approved By</p>
                </div> */}
            </div>

            {/* User */}
            <div className="mt-4">
                <UserSelect
                    value={selectedUser}
                    onChange={handleUserChange}
                    label="User"
                    placeholder="Search and select user..."
                    required={false}
                    isClearable
                />
            </div>

            {/* Action Buttons */}
            <div className="flex justify-end gap-3 mt-6">
                <button
                    onClick={handleCancel}
                    className="px-5 py-1 rounded-md border border-gray-400 text-gray-600 hover:bg-gray-100"
                >
                    Cancel
                </button>

                <button
                    onClick={handleSave}
                    className="px-5 py-1 rounded-md bg-green-600 hover:bg-green-700 text-white"
                >
                    Save PGRN
                </button>
            </div>
        </div>
    );
};

export default PgrnCreate;