import type { FC } from "react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { RootState } from "@store/index";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import Constants from "@constants/api";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import { useParams } from "react-router-dom";
import UserSelect, { type UserOption } from '@components/admin/UserSelect';

interface Row {
    woDate: string;
    productId: string;
    partDescription: string;
    partNumber: string;
    customerId: string;
    customerName: string;
    mrinId: string;
    shopOrderNo: string;
    uom: string;
    requiredQty: number;
    issueQty: number;
    price: number;
    totalValue: number;
    grnNo: string;
    issueDate: string;
    remarks: string;
    operatorCode: string;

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
    hsn_number?: string;
    category: { id: string; name: string; } | null;
    unit: { id: string; name: string; } | null;
    prices: { selling: number; purchase: number | null; };
}

interface Customer {
    id: string;
    name: string;
}

interface MRIN {
    id: string;
    mrinNumber: string;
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
    position: { top: number; left: number; width: number };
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

const EditExcessIssue: FC = () => {
    const navigate = useNavigate();
    const { token, user } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const { format } = useCurrencyFormatter();
    const { id } = useParams();

    // Refs for handling clicks outside and positioning
    const searchRef = useRef<HTMLDivElement>(null);
    const dropdownRef = useRef<HTMLUListElement | null>(null);

    const customerSearchRef = useRef<HTMLDivElement>(null);
    const customerDropdownRef = useRef<HTMLUListElement | null>(null);

    const mrinSearchRef = useRef<HTMLDivElement>(null);
    const mrinDropdownRef = useRef<HTMLUListElement | null>(null);

    // State for debounced search terms (global for API calls)
    const [debouncedSearchTerm, setDebouncedSearchTerm] = useState<string>("");
    const [debouncedSearchTermCustomer, setDebouncedSearchTermCustomer] = useState<string>("");
    const [debouncedSearchTermMrin, setDebouncedSearchTermMrin] = useState<string>("");

    // State for dropdown visibility and active item
    const [showDropdown, setShowDropdown] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const [currentRowIndex, setCurrentRowIndex] = useState<number>(0);

    const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
    const [currentCustomerRowIndex, setCurrentCustomerRowIndex] = useState<number>(0);

    const [showMrinDropdown, setShowMrinDropdown] = useState(false);
    const [currentMrinRowIndex, setCurrentMrinRowIndex] = useState<number>(0);

    // Data
    const [products, setProducts] = useState<Product[]>([]);
    const [isLoadingProducts, setIsLoadingProducts] = useState(false);

    const [customers, setCustomers] = useState<Customer[]>([]);
    const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);

    const [mrins, setMrins] = useState<MRIN[]>([]);
    const [isLoadingMrins, setIsLoadingMrins] = useState(false);

    const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0, width: 0 });
    const [customerDropdownPosition, setCustomerDropdownPosition] = useState({ top: 0, left: 0, width: 0 });
    const [mrinDropdownPosition, setMrinDropdownPosition] = useState({ top: 0, left: 0, width: 0 });

    const [rows, setRows] = useState<Row[]>([
        {
            woDate: "",
            productId: "",
            partDescription: "",
            partNumber: "",
            customerId: "",
            customerName: "",
            mrinId: "",
            shopOrderNo: "",
            uom: "",
            requiredQty: 0,
            issueQty: 0,
            price: 0,
            totalValue: 0,
            grnNo: "",
            issueDate: "",
            remarks: "",
            operatorCode: "",
            searchInput: "",
            customerSearchInput: "",
            mrinSearchInput: ""
        }
    ]);
    const [einDate, setEinDate] = useState(new Date().toISOString().split("T")[0]);
    const [einNumber, setEinNumber] = useState("");

    const [updatedById, setUpdatedById] = useState("");
    const [selectedUser, setSelectedUser] = useState<UserOption | null>(null);

    const fetchEIN = async () => {
        try {

            const response = await axios.get(
                `${Constants.FETCH_EXCESS_ISSUE_DETAILS_URL}/${id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const ein = response.data.data;

            setEinDate(ein.einDate ? ein.einDate.split("T")[0] : "");
            setEinNumber(ein.einNumber || "");
            setUpdatedById(ein.updatedById && ein.updatedById !== '' ? ein.updatedById : ein.createdById || "")

            const userId = ein.updatedById && ein.updatedById !== '' ? ein.updatedById : ein.createdById || user?.id || '';

            // Set the selected user for AsyncSelect
            if (userId) {
                try {
                    const userResponse = await axios.get(`${Constants.FETCH_USER_BY_ID_URL}/${userId}`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });

                    if (userResponse.data.data) {
                        const userData = userResponse.data.data;
                        const selectedUserData: UserOption = {
                            id: userData.id,
                            firstName: userData.firstName || '',
                            lastName: userData.lastName || '',
                            email: userData.email || ''
                        };
                        setSelectedUser(selectedUserData);
                    }
                } catch (error) {
                    console.error('Error fetching user details:', error);
                    // Don't set fallback here, let the auto-select handle it
                }
            }

            const formattedRows = ein.items.map((item: any) => ({
                ...item,
                woDate: item.woDate
                    ? new Date(item.woDate).toISOString().split("T")[0]
                    : "",
                searchInput: item.partDescription,
                customerSearchInput: item.customerName,
                mrinSearchInput: item.shopOrderNo
            }));

            setRows(formattedRows);

        } catch (error) {
            console.error("Error fetching EIN:", error);
        }
    };

    useEffect(() => {
        if (id) {
            fetchEIN();
        }
    }, [id]);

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
    const updateCustomerDropdownPosition = () => {
        if (customerSearchRef.current) {
            const rect = customerSearchRef.current.getBoundingClientRect();
            setCustomerDropdownPosition({
                top: rect.bottom + window.scrollY,
                left: rect.left + window.scrollX,
                width: rect.width
            });
        }
    };
    const updateMrinDropdownPosition = () => {
        if (mrinSearchRef.current) {
            const rect = mrinSearchRef.current.getBoundingClientRect();
            setMrinDropdownPosition({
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

            if (
                customerSearchRef.current &&
                !customerSearchRef.current.contains(target) &&
                customerDropdownRef.current &&
                !customerDropdownRef.current.contains(target)
            ) {
                setShowCustomerDropdown(false);
            }

            if (
                mrinSearchRef.current &&
                !mrinSearchRef.current.contains(target) &&
                mrinDropdownRef.current &&
                !mrinDropdownRef.current.contains(target)
            ) {
                setShowMrinDropdown(false);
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
                activeItem.scrollIntoView({ block: "nearest", behavior: "smooth" });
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

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearchTermCustomer(rows[currentCustomerRowIndex]?.customerSearchInput || "");
        }, 500);

        return () => clearTimeout(timer);
    }, [rows, currentCustomerRowIndex]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearchTermMrin(rows[currentMrinRowIndex]?.mrinSearchInput || "");
        }, 500);

        return () => clearTimeout(timer);
    }, [rows, currentMrinRowIndex]);

    // Handle user selection change
    const handleUserChange = (selectedOption: UserOption | null) => {
        setSelectedUser(selectedOption);
        setUpdatedById(selectedOption?.id || user?.id || user?._id || '');
    };

    useEffect(() => {
        if (user && !selectedUser) {
            const currentUser: UserOption = {
                id: user._id || user.id,
                firstName: user.firstName || '',
                lastName: user.lastName || '',
            };
            setSelectedUser(currentUser);
            setUpdatedById(user._id || user.id)
        }
    }, [user]);

    // Fetch products on search
    useEffect(() => {
        const fetchProducts = async () => {
            if (debouncedSearchTerm === undefined) return;

            try {
                setIsLoadingProducts(true);
                const response = await axios.get(
                    `${Constants.FETCH_PRODUCTS_WITH_SEARCH_URL}?search=${debouncedSearchTerm || ""}`,
                    { headers: { Authorization: `Bearer ${token}` } }
                );

                const availableProducts = response.data.data.filter(
                    (p: Product) => p.category?.name === "Raw Material"
                );

                setProducts(availableProducts);
            } catch (error) {
                console.error("Error fetching products:", error);
                setProducts([]);
            } finally {
                setIsLoadingProducts(false);
            }
        };

        fetchProducts();

    }, [debouncedSearchTerm, token]);

    // Fetch customers on search
    useEffect(() => {
        const fetchCustomers = async () => {
            if (debouncedSearchTermCustomer === undefined) return;

            try {
                setIsLoadingCustomers(true);
                const response = await axios.get(`${Constants.GET_CUSTOMERS_WITH_SEARCH_URL}`, {
                    params: { search: debouncedSearchTermCustomer, limit: 100, page: 1 },
                    headers: { 'Authorization': `Bearer ${token}` }
                });

                setCustomers(response.data.data.customers);
            } catch (error) {
                console.error("Error fetching customers:", error);
                setCustomers([]);
            } finally {
                setIsLoadingCustomers(false);
            }
        };

        fetchCustomers();

    }, [debouncedSearchTermCustomer, token]);

    // Fetch MRINs on search
    useEffect(() => {
        const fetchMrins = async () => {
            if (debouncedSearchTermMrin === undefined) return;

            try {
                setIsLoadingMrins(true);
                const response = await axios.get(`${Constants.FETCH_MRIN_WITH_SEARCH_URL}`, {
                    params: { search: debouncedSearchTermMrin, limit: 100, page: 1 },
                    headers: { 'Authorization': `Bearer ${token}` }
                });

                setMrins(response.data.data);
            } catch (error) {
                console.error("Error fetching MRINs:", error);
                setMrins([]);
            } finally {
                setIsLoadingMrins(false);
            }
        };

        fetchMrins();

    }, [debouncedSearchTermMrin, token]);

    const handleProductSelect = (product: Product) => {
        const updated = [...rows];

        updated[currentRowIndex].productId = product.id;
        updated[currentRowIndex].partDescription = product.name;
        updated[currentRowIndex].partNumber = product.code || "";
        updated[currentRowIndex].uom = product.unit?.name || "";
        updated[currentRowIndex].price = product.prices.selling || 0;
        updated[currentRowIndex].searchInput = product.name;

        setRows(updated);
        setShowDropdown(false);
        setActiveIndex(-1);
    };

    const handleCustomerSelect = (customer: Customer) => {
        const updated = [...rows];

        updated[currentCustomerRowIndex].customerId = customer.id;
        updated[currentCustomerRowIndex].customerName = customer.name;
        updated[currentCustomerRowIndex].customerSearchInput = customer.name;

        setRows(updated);
        setShowCustomerDropdown(false);
    };

    const handleMrinSelect = (mrin: MRIN) => {
        const updated = [...rows];

        updated[currentMrinRowIndex].mrinId = mrin.id;
        updated[currentMrinRowIndex].shopOrderNo = mrin.mrinNumber;
        updated[currentMrinRowIndex].mrinSearchInput = mrin.mrinNumber;

        setRows(updated);
        setShowMrinDropdown(false);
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

    const handleCustomerSearchFocus = (rowIndex: number) => {
        setCurrentCustomerRowIndex(rowIndex);
        updateCustomerDropdownPosition();
        setShowCustomerDropdown(true);
    };

    const handleCustomerSearchChange = (rowIndex: number, value: string) => {
        const updated = [...rows];
        updated[rowIndex].customerSearchInput = value;
        setRows(updated);
        setCurrentCustomerRowIndex(rowIndex);
        setShowCustomerDropdown(true);
    };

    const handleMrinSearchFocus = (rowIndex: number) => {
        setCurrentMrinRowIndex(rowIndex);
        updateMrinDropdownPosition();
        setShowMrinDropdown(true);
    };

    const handleMrinSearchChange = (rowIndex: number, value: string) => {
        const updated = [...rows];
        updated[rowIndex].mrinSearchInput = value;
        setRows(updated);
        setCurrentMrinRowIndex(rowIndex);
        setShowMrinDropdown(true);
    };

    const addRow = () => {
        setRows([
            ...rows,
            {
                woDate: "",
                productId: "",
                partDescription: "",
                partNumber: "",
                customerId: "",
                customerName: "",
                mrinId: "",
                shopOrderNo: "",
                uom: "",
                requiredQty: 0,
                issueQty: 0,
                price: 0,
                totalValue: 0,
                grnNo: "",
                issueDate: "",
                remarks: "",
                operatorCode: "",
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
        if (field === "requiredQty" || field === "price") {
            const qty = field === "requiredQty" ? Number(value) : updated[index].requiredQty;
            const price = field === "price" ? Number(value) : updated[index].price;

            updated[index].totalValue = qty * price;
        }

        setRows(updated);
    };

    const handleSave = async () => {

        const isValid = rows.every(
            row => row.productId && row.customerId && row.mrinId && row.requiredQty > 0
        );

        if (!isValid) {
            toast.error("Please fill product, customer, MRIN and quantity");
            return;
        }

        const payload = {
            einDate,
            items: rows.map(row => ({
                woDate: row.woDate,
                productId: row.productId,
                partDescription: row.partDescription,
                partNumber: row.partNumber,
                customerId: row.customerId,
                customerName: row.customerName,
                mrinId: row.mrinId,
                shopOrderNo: row.shopOrderNo,
                uom: row.uom,
                requiredQty: row.requiredQty,
                issueQty: row.issueQty,
                price: row.price,
                totalValue: row.totalValue,
                grnNo: row.grnNo,
                issueDate: row.issueDate,
                remarks: row.remarks,
                operatorCode: row.operatorCode
            })),
            updatedById: updatedById
        };

        try {
            await axios.put(
                `${Constants.UPDATE_EXCESS_ISSUE_URL}/${id}`,
                payload,
                {
                    headers: { Authorization: `Bearer ${token}` }
                }
            );

            toast.success("Excess Issue Updated Successfully!");
            navigate("/admin/excess-issues");
        } catch (error) {
            console.error(error);
            toast.error("Failed to save excess issue");
        }
    };

    const handleCancel = () => {
        navigate('/admin/excess-issues');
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

                    <h1 className="text-xl font-bold">EXCESS ISSUE NOTE</h1>

                    <div className="border-l text-sm">
                        <div className="p-2">
                            <label className="font-semibold">EIN NO: </label>
                            <input
                                value={einNumber}
                                readOnly
                                className="px-2 focus:outline-0"
                            />
                        </div>
                        <div className="p-2 border-t">
                            <label className="font-semibold">DATE: </label>
                            <input
                                type="date"
                                value={einDate}
                                onChange={(e) => setEinDate(e.target.value)}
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
                                <td className="border font-bold p-2 w-28">Part Number</td>
                                <td className="border font-bold p-2 w-28">Customer Name</td>
                                <td className="border font-bold p-2">Shop Order</td>
                                <td className="border font-bold p-2">UOM</td>
                                <td className="border font-bold p-2">Required Qty</td>
                                <td className="border font-bold p-2">Issued Qty</td>
                                <td className="border font-bold p-2">Price</td>
                                <td className="border font-bold p-2">Total Value</td>
                                <td className="border font-bold p-2">GRN No</td>
                                <td className="border font-bold p-2">Issue Date</td>
                                <td className="border font-bold p-2">Remarks</td>
                                <td className="border font-bold p-2">Operator Code</td>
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
                                            items={products.map(p => ({ id: p.id, label: p.name }))}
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
                                            value={row.partNumber}
                                            onChange={(e) =>
                                                handleChange(index, "partNumber", e.target.value)
                                            }
                                            readOnly
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                        />
                                    </td>

                                    <td className="border">
                                        <div ref={customerSearchRef}>
                                            <input
                                                value={row.customerSearchInput}
                                                onChange={(e) => handleCustomerSearchChange(index, e.target.value)}
                                                onFocus={() => handleCustomerSearchFocus(index)}
                                                className="w-full p-2 focus:outline-0"
                                                placeholder="Search customer..."
                                            />
                                        </div>

                                        <SearchDropdown
                                            items={customers.map(c => ({ id: c.id, label: c.name }))}
                                            loading={isLoadingCustomers}
                                            position={customerDropdownPosition}
                                            show={showCustomerDropdown && currentCustomerRowIndex === index}
                                            onSelect={(item) => {
                                                const customer = customers.find(c => c.id === item.id)!;
                                                handleCustomerSelect(customer);
                                            }}
                                            dropdownRef={customerDropdownRef}
                                        />
                                    </td>

                                    <td className="border">
                                        <div ref={mrinSearchRef}>
                                            <input
                                                value={row.mrinSearchInput}
                                                onChange={(e) => handleMrinSearchChange(index, e.target.value)}
                                                onFocus={() => handleMrinSearchFocus(index)}
                                                className="w-full p-2 focus:outline-0"
                                                placeholder="Search MRIN..."
                                            />
                                        </div>

                                        <SearchDropdown
                                            items={mrins.map(m => ({
                                                id: m.id,
                                                label: m.mrinNumber,
                                                value: m
                                            }))}
                                            loading={isLoadingMrins}
                                            position={mrinDropdownPosition}
                                            show={showMrinDropdown && currentMrinRowIndex === index}
                                            onSelect={(item) => {
                                                handleMrinSelect(item.value);
                                            }}
                                            dropdownRef={mrinDropdownRef}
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
                                            type="number"
                                            value={row.requiredQty}
                                            onChange={(e) =>
                                                handleChange(index, "requiredQty", Number(e.target.value))
                                            }
                                            onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                            className="w-full p-2 focus:outline-0"
                                            min="0"
                                            step="any"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            readOnly
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            type="number"
                                            value={row.price}
                                            readOnly
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                            step="any"
                                        />
                                    </td>

                                    <td className="border text-center font-semibold">
                                        {format(row.totalValue)}
                                    </td>

                                    <td className="border">
                                        <input
                                            readOnly
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            type="text"
                                            readOnly
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            readOnly
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            value={row.operatorCode}
                                            onChange={(e) =>
                                                handleChange(index, "operatorCode", e.target.value)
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
                {/* <div className="grid grid-cols-4 gap-6 mt-10 text-center font-semibold">
                    <p className="border-t pt-2">Prepared By</p>
                    <p className="border-t pt-2">Issued By</p>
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
                    Update Excess Issue Note
                </button>
            </div>
        </div>
    );
};

export default EditExcessIssue;