import PaginationWrapper from "@components/admin/PaginationWrapper";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import Constants from "@constants/api";
import type {RootState} from "@store/index";
import axios from "axios";
import {
    HistoryIcon,
    TriangleAlert,
    // MinusCircle, 
    // PlusCircleIcon
} from "lucide-react";
import {useEffect, useState} from "react";
import {useSelector} from "react-redux";
import {useSearchParams} from "react-router-dom";
import type {InventoryData, InventoryHistoryData, ProductInventoryLogs} from "@models/inventory";
import {useCurrencyFormatter} from "@hooks/useCurrencyFormatter";
import Modal from "@components/admin/Modal";
import HistoryModal from "./HistoryModal";
import NewInventoryModal from "./NewInventoryModal";
// import PermissionGuard from "@components/admin/PermissionGuard";
// import {hasPermission} from "@utils/hasPermission";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import SubmitButton from "@components/admin/SubmitButton";
import ProfileCard from "@components/admin/ProfileImage";
import InventoryLogModal from "./InventoryLogModal";

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

interface InventoryFormData {
    productId: string;
    quantity: number;
    wip: number;
    type: string;
    notes: string | null;
}

const initialFormData: InventoryFormData = {productId: '', quantity: 0, type: '', wip: 0, notes: null};
const InventoryList: React.FC = () => {
    const {token} = useSelector((state: RootState) => state.auth);
    // const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    // const permissions = systemSettings?.permissions || [];
    const [inventories, setInventories] = useState<InventoryData[]>([]);
    const [stockUpdateType, setStockUpdateType] = useState<string>('');
    const [itemToUpdate, setItemToUpdate] = useState<InventoryData | null>(null);
    const [isStockUpdateModalOpen, setStockUpdateModalOpen] = useState<boolean>(false);
    const [formData, setFormData] = useState<InventoryFormData>(initialFormData);
    const [formErrors, setFormErrors] = useState<{[key: string]: string}>({});
    const [historyModalOpen, setHistoryModalOpen] = useState<boolean>(false);
    const [inventoryLogModalOpen, setInventoryLogModalOpen] = useState<boolean>(false);
    const [inventoryLogs, setInventoryLogs] = useState<ProductInventoryLogs[]>([])
    // const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);

    const [historyData, _setHistory] = useState<InventoryHistoryData | null>(null);
    const [newInventoryModalOpen, setNewInventoryModalOpen] = useState<boolean>(false);
    const [searchParams, setSearchParams] = useSearchParams();
    const [pagination, setPagination] = useState<PaginationData>({total: 0, page: 1, limit: 10, totalPages: 1});
    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const {format} = useCurrencyFormatter();
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isSaving, setIsSaving] = useState<boolean>(false);

    const [currentProductName, setCurrentProductName] = useState<string>('');
    const [currentProductCode, setCurrentProductCode] = useState<string>('');
    const [selectedRange, setSelectedRange] = useState<string>("");

    const handleSearch = (value: string) => {
        setSearchParams({
            search: value,
            limit: String(limit),
            page: String(page)
        });
    }

    const handlePageLengthChange = (value: number) => {
        setSearchParams({
            search,
            limit: String(value),
            page: String(page)
        });
    }

    const fetchInventories = async () => {
        try {
            setIsLoading(true);
            const response = await axios.get(Constants.FETCH_INVENTORY_LIST_URL, {
                params: {search, limit, page},
                headers: {'Authorization': `Bearer ${token}`}
            });
            let data = response.data.data;
            if (data.length > 0) {
                setInventories(data);
            } else {
                setInventories([]);
            }

            if (response.data.pagination) {
                setPagination(response.data.pagination);
            }
        } catch (error) {
            console.error("Error fetching inventories:", error);
        } finally {
            setIsLoading(false);
        }
    }

    useEffect(() => {
        fetchInventories();
    }, [search, limit, page, token]);

    // const handleHistory = async (inventory: InventoryData) => {
    //     try {
    //         const response = await axios.get(`${Constants.FETCH_INVENTORY_HISTORY_URL}/${inventory._id}`, {
    //             headers: {'Authorization': `Bearer ${token}`},
    //         })
    //         const history = response.data.data;
    //         setHistoryModalOpen(true);
    //         setHistory(history);
    //     } catch (error) {
    //         console.error("Error fetching inventory history:", error);
    //     }
    // }

    // invemtory log function
    const handleInventoryLog = async (inventory: InventoryData) => {
        try {
            const response = await axios.get(`${Constants.GET_PRODUCT_INVENTORY_LOGS_URL}/${inventory.productDetails._id}`, {
                headers: {'Authorization': `Bearer ${token}`},
            })
            const logsData = response.data.data;
            console.log(logsData)
            setInventoryLogModalOpen(true);
            setInventoryLogs(logsData);
            setCurrentProductName(inventory.productDetails.name);
            setCurrentProductCode(inventory.productDetails.code);
        } catch (err) {

        }
    }

    // const handleStockUpdate = (inventory: InventoryData, type: string) => {
    //     setFormData(initialFormData);
    //     setFormData(prev => ({...prev, type: type, productId: inventory.productId || ''}));
    //     setFormErrors({});
    //     setStockUpdateType(type);
    //     setItemToUpdate(inventory);
    //     setStockUpdateModalOpen(true);
    // }

    const validateForm = (): boolean => {
        const newErrors: {[key: string]: string} = {};
        if (formData.quantity <= 0) newErrors.quantity = 'Quantity must be greater than 0.';
        if (formData.quantity > 100000) newErrors.quantity = 'Quantity cannot exceed 100000.';
        // if remove type is selected don't allow quantity greater than itemToUpdate.quantity
        if (stockUpdateType === 'stock_out' && itemToUpdate?.quantity && formData.quantity > itemToUpdate.quantity) newErrors.quantity = `Quantity cannot exceed item quantity (${itemToUpdate.quantity}).`;
        setFormErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    }
    const handleStockUpdateSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setFormErrors({});
        if (!validateForm()) return;
        try {
            setIsSaving(true);
            await axios.post(Constants.UPDATE_INVENTORY_URL, formData, {
                headers: {'Authorization': `Bearer ${token}`}
            });
            setStockUpdateModalOpen(false);
            setItemToUpdate(null);
            setStockUpdateType('');
            fetchInventories();
        } catch (error) {
            console.error("Error updating inventory:", error);
        } finally {
            setIsSaving(false);
        }
    }

    // const handleNewInventoryClick = () => {
    //     setNewInventoryModalOpen(true);
    //     setFormErrors({});
    // }

    const handleNewInventorySuccess = () => {
        setNewInventoryModalOpen(false);
        fetchInventories();
    }
    const handlePageChange = (page: number) => {
        setSearchParams({
            search: search || '',
            limit: limit ? String(limit) : '10',
            page: String(page)
        });
    }

    // Calculate pagination display text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);


    // Download Moving product report
    const downloadReport = async () => {
        if (!selectedRange) return;

        try {
            const response = await axios.get(
                `${Constants.GET_MOVING_PRODUCT_REPORT}?range=${selectedRange}`,
                {
                    responseType: "blob",
                    headers: {'Authorization': `Bearer ${token}`}
                }
            );

            const url = window.URL.createObjectURL(new Blob([response.data]));

            const link = document.createElement("a");
            link.href = url;
            link.download = `Moving_Product_Report_${selectedRange}.xlsx`;
            document.body.appendChild(link);
            link.click();
            link.remove();

            window.URL.revokeObjectURL(url);
        } catch (error) {
            console.error(error);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">Inventory</h1>
                {/* {hasPermission(permissions, 'inventory', 'create') && (
                    <button
                        onClick={handleNewInventoryClick}
                        className="bg-[#2baf5a] hover:bg-green-800 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2">
                        <CirclePlusIcon size={14} /> New Inventory
                    </button>
                )} */}
            </div>

            {/* Search Input & PageLength */}
            <div className="flex justify-between items-center">
                <input
                    type="text"
                    placeholder="Search..."
                    value={search}
                    onChange={(e) => handleSearch(e.target.value)}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64  text-gray-950  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                />

                <div className="flex items-center gap-2">
                    <label className="text-gray-950  font-semibold">Moving Product Report:</label>
                    <select
                        value={selectedRange}
                        onChange={(e) => setSelectedRange(e.target.value)}
                        className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="">Select Range</option>
                        <option value="0-40">0 - 40 Days</option>
                        <option value="41-60">41 - 60 Days</option>
                        <option value="61-90">61 - 90 Days</option>
                        <option value="90+">90+ Days</option>
                    </select>

                    <button
                        onClick={downloadReport}
                        disabled={!selectedRange}
                        className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white px-4 py-2 rounded-md text-sm"
                    >
                        Download Report
                    </button>
                    <select
                        value={limit}
                        onChange={(e) => handlePageLengthChange(Number(e.target.value))}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white  text-gray-950  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                    >
                        {[10, 25, 50].map((num) => (
                            <option className="text-gray-950 " key={num} value={num}>{num} / page</option>
                        ))}
                    </select>
                </div>

            </div>
            {/* Invoice Table */}
            <Table headers={["#", "Name", "Unit", "Quantity", "Wip", "Selling Price", "Purchase Price", "Stock Actions"]}>
                {!isLoading && inventories && inventories.map((inventory, index) => (
                    <TableRow
                        key={inventory._id}
                        index={(page - 1) * limit + index + 1}
                        row={inventory}
                        columns={[
                            <ProfileCard
                                imageUrl={inventory.productDetails.product_image ?? ""}
                                name={inventory.productDetails.name ?? ""}
                                email={inventory.productDetails.code ?? ""}
                            />,
                            inventory?.productDetails?.unit_name,

                            // inventory.quantity,
                            <div className="flex items-center gap-2">
                                <span className={inventory.quantity <= (inventory.productDetails.minimumQty || 0) ? 'text-red-600 font-bold' : ''}>
                                    {inventory.quantity}
                                </span>
                                {inventory.quantity <= (inventory.productDetails.minimumQty || 0) && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-1 text-xs font-medium text-red-600 leading-none">
                                        <TriangleAlert size={12} className="shrink-0" />
                                        <span>Low Stock</span>
                                    </span>
                                )}
                            </div>,

                            inventory.wip,
                            format(inventory.productDetails.selling_price),
                            format(inventory.productDetails.purchase_price),
                            < div className="flex gap-2" >
                                {/* History */}
                                {/* <span
                                    onClick={() => handleHistory(inventory)}
                                    className="inline-flex items-center gap-1 rounded-md bg-purple-100 px-2 py-1 text-xs font-medium text-purple-600 cursor-pointer">
                                    <HistoryIcon className="h-4 w-4" />
                                    History
                                </span> */}
                                {/* Inventory Log */}
                                <span
                                    onClick={() => handleInventoryLog(inventory)}
                                    className="inline-flex items-center gap-1 rounded-md bg-amber-200 px-2 py-1 text-xs font-medium text-amber-600 cursor-pointer">
                                    <HistoryIcon className="h-4 w-4" />
                                    Inventory Log
                                </span>

                                {/* Stock In */}
                                {/* <PermissionGuard moduleSlug="inventory" action="edit">
                                    <span
                                        onClick={() => handleStockUpdate(inventory, 'stock_in')}
                                        className="inline-flex items-center gap-1 rounded-md bg-green-100 px-2 py-1 text-xs font-medium text-green-700 cursor-pointer">
                                        <PlusCircleIcon className="h-4 w-4" />
                                        Stock In
                                    </span>
                                </PermissionGuard> */}

                                {/* Stock Out */}
                                {/* <PermissionGuard moduleSlug="inventory" action="edit">
                                    <span
                                        onClick={() => handleStockUpdate(inventory, 'stock_out')}
                                        className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-1 text-xs font-medium text-red-700 cursor-pointer">
                                        <MinusCircle className="h-4 w-4" />
                                        Stock Out
                                    </span>
                                </PermissionGuard> */}
                            </div>

                        ]}
                    />
                ))}
                {
                    !isLoading && inventories.length === 0 && (
                        <tr key="no-quotations">
                            <td className="text-center py-2 text-gray-950  font-semibold" colSpan={10}>
                                No Items Found
                            </td>
                        </tr>
                    )
                }

                {
                    isLoading && (
                        <tr key="table-loader">
                            <td className="text-center py-2 text-gray-950  font-semibold" colSpan={10}>
                                <LoaderSpinner />
                            </td>
                        </tr>
                    )
                }

            </Table >

            {/* Pagination Component */}
            < PaginationWrapper
                count={pagination.totalPages}
                page={page}
                from={from}
                to={to}
                total={pagination.total}
                onChange={(_, newPage) => handlePageChange(newPage)}
                paginationVariant="outlined"
                paginationShape="rounded"
            />

            {/* Stock Update Modal */}
            < Modal isOpen={isStockUpdateModalOpen}
                onClose={() => setStockUpdateModalOpen(false)}
                title={stockUpdateType === 'stock_in' ? 'Add Stock' : 'Remove Stock'}>
                <form onSubmit={handleStockUpdateSubmit}>
                    <div className="mb-4">
                        <label className="block text-gray-700  font-semibold mb-2">Product Name</label>
                        <input
                            type="text"
                            value={itemToUpdate?.productDetails.name}
                            readOnly
                            className="border border-gray-300 bg-gray-100 mt-1 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                    </div>
                    <div className="flex gap-4">
                        <div className="mb-4 w-1/2">
                            <label className="block text-gray-700  font-semibold mb-2">Quantity</label>
                            <input
                                type="number"
                                value={Number(formData.quantity) || 0}
                                onChange={(e) => setFormData({...formData, quantity: Number(e.target.value)})}
                                className="border border-gray-300 mt-1 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                            />
                            {formErrors.quantity && <p className="text-red-500 text-xs mt-1">{formErrors.quantity}</p>}
                        </div>
                        <div className="mb-4 w-1/2">
                            <label className="block text-gray-700  font-semibold mb-2">Unit <em className="text-red-500">*</em></label>
                            <input
                                type="text"
                                value={itemToUpdate?.productDetails.unit_name}
                                readOnly
                                className="border border-gray-300 bg-gray-100 mt-1 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                            />
                        </div>
                    </div>
                    <div className="mb-4">
                        <label className="block text-gray-700  font-semibold mb-2">Notes</label>
                        <textarea
                            value={formData.notes || ''}
                            onChange={(e) => setFormData({...formData, notes: e.target.value})}
                            className="border border-gray-300 mt-1 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                    </div>
                    <div className="flex justify-end gap-4">
                        <button
                            type="button"
                            onClick={() => setStockUpdateModalOpen(false)}
                            className="px-4 py-2 bg-gray-300 text-gray-950 rounded-md hover:bg-gray-400 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 cursor-pointer"
                        >
                            Cancel
                        </button>
                        <SubmitButton isDisabled={isSaving} isLoading={isSaving}>{stockUpdateType === 'stock_in' ? 'Add Stock' : 'Remove Stock'}</SubmitButton>
                    </div>
                </form>
            </Modal >

            {/* Inventory History Modal */}
            <HistoryModal
                isOpen={historyModalOpen}
                onClose={() => setHistoryModalOpen(false)}
                data={historyData}
            />

            <InventoryLogModal
                isOpen={inventoryLogModalOpen}
                onClose={() => setInventoryLogModalOpen(false)}
                data={inventoryLogs}
                productName={currentProductName}
                productCode={currentProductCode}
            />

            {/* New Inventory Modal */}
            < NewInventoryModal
                isOpen={newInventoryModalOpen}
                onClose={() => setNewInventoryModalOpen(false)}
                onSuccess={handleNewInventorySuccess} />
        </div >
    );
};

export default InventoryList;