import {useEffect, useState} from "react";
import type {FC, ChangeEvent} from "react";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import {CirclePlusIcon, Edit, Trash2Icon, Eye} from "lucide-react";
// import {useCurrencyFormatter} from "@hooks/useCurrencyFormatter";
import {useNavigate} from "react-router-dom";
import axios from "axios";
import Constants from "@constants/api";
import type {RootState} from "@store/index";
import {useSelector} from "react-redux";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import {toast} from 'react-toastify'
import StatusBadge from "@components/admin/StatusBadge";
import {hasPermission} from "@utils/hasPermission";


interface SparePurchase {
    _id: string;
    orderNumber: string;
    orderDate: string;
    orderType: "Request" | "New";
    status: string;
    deliveryDate: string | null;

    billTo?: {
        _id: string;
        supplier_name: string;
        supplier_email?: string;
        supplier_phone?: string;
    };

    billFrom?: {
        _id: string;
        email: string;
    };

    spareRequest?: {
        _id: string;
        req_number: string;
    };

    totalAmount: number;
    isDeleted: boolean;
}


// interface PurchaseOrderResponse {
//     data: PurchaseOrder[];
//     total: number;
//     page: number;
//     limit: number;
//     totalPages: number;
// }




const PurchaseSpareList: FC = () => {

    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const [purchaseOrders, setPurchaseOrders] = useState<SparePurchase[]>([]);
    const [search, setSearch] = useState("");
    const [limit, setLimit] = useState(10);
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(false);
    // const {format} = useCurrencyFormatter();
    const navigate = useNavigate();
    const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
    const [selectedPurchaseOrder, setSelectedPurchaseOrder] = useState<SparePurchase | null>()
    const [isDeleting, setIsDeleting] = useState<boolean>(false)
    // const [purchaseTypePopUp, setPurchaseTypePopUp] = useState<boolean>(false)
    const tableHeaders = [
        "#",
        'Order Number',
        "Supplier",
        "Date",
        "Amount",
        "Status",
        // "Color",
        "Actions",
    ];

    // LOAD DUMMY DATA
    useEffect(() => {
        // setLoading(true);
        fetchPurchase();
        // Simulating an API call with dummy data
        // setTimeout(() => {
        //     setPurchaseOrders(DUMMY_PURCHASE_ORDERS);
        //     setTotal(DUMMY_PURCHASE_ORDERS.length);
        //     setTotalPages(1);
        //     setLoading(false);
        // }, 300);
    }, [token]);


    const fetchPurchase = async () => {
        try {
            setLoading(true);

            const response = await axios.get(
                `${Constants.SPARE_PURCHASE}?page=${page}&limit=${limit}&search=${search}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            if (response.data.success) {
                setPurchaseOrders(response.data.data || []);

                setTotal(response.data.pagination?.totalOrders || 0);

                setTotalPages(
                    response.data.pagination?.totalPages || 1
                );
            } else {
                setPurchaseOrders([]);
                setTotal(0);
                setTotalPages(1);

                toast.error(
                    response.data.message || "Failed to fetch purchase orders"
                );
            }
        } catch (error: any) {
            console.error("Error fetching purchase orders:", error);

            setPurchaseOrders([]);
            setTotal(0);
            setTotalPages(1);

            toast.error(
                error?.response?.data?.message ||
                "Failed to fetch purchase orders"
            );
        } finally {
            setLoading(false);
        }
    };
    // TABLE ACTIONS
    const tableActions = [
        {
            label: "Edit",
            icon: <Edit size={14} />,
            onClick: (item: SparePurchase) => {
                navigate(`/admin/spare-purchase-create/edit/${item._id}`)
            },
            hideWhen: () => !hasPermission(permissions, "spare-purchase-list", "edit"),
        },
        {
            label: "Delete",
            icon: <Trash2Icon size={14} />,
            onClick: (item: SparePurchase) => {
                setSelectedPurchaseOrder(item);
                setShowDeleteModal(true)
            },
            hideWhen: () => !hasPermission(permissions, "spare-purchase-list", "delete"),
        },
        {
            label: "View",
            icon: <Eye size={14} />,
            onClick: (item: SparePurchase) => {
                navigate(`/admin/spare-purchase-list/view/${item._id}`)
            },
        },

    ].filter((action) => !(typeof action.hideWhen === "function" && action.hideWhen()));

    // SEARCH
    const handleSearch = (value: string) => {setSearch(value); setPage(1);};

    // LIMIT
    const handlePageLengthChange = (newLimit: number) => {setLimit(newLimit); setPage(1);};

    // PAGE
    const handlePageChange = (newPage: number) => {setPage(newPage);};

    // FROM / TO
    const from = total === 0 ? 0 : (page - 1) * limit + 1;
    const to = Math.min(page * limit, total);

    const confirmDelete = async () => {
        if (!selectedPurchaseOrder?._id) {
            toast.error("Purchase order not selected.");
            return;
        }

        try {
            setIsDeleting(true);

            await axios.delete(
                `${Constants.SPARE_PURCHASE}/${selectedPurchaseOrder._id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            toast.success(
                `"${selectedPurchaseOrder.orderDate}" has been deleted successfully.`
            );

            // Close delete confirmation modal
            setShowDeleteModal(false);

            // Clear selected purchase order
            setSelectedPurchaseOrder(null);
            fetchPurchase()

        } catch (error) {
            console.error(
                "Error deleting purchase order:",
                error
            );

            toast.error(
                "Failed to delete the purchase order. Please try again."
            );

        } finally {
            setIsDeleting(false);
            // navigate
        }
    };

    // console.log
    return (

        <div className="space-y-4 overflow-hidden">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold text-gray-950">
                    Purchase Orders
                </h1>
            </div>

            <div className="flex flex-col justify-between gap-4 md:flex-row">
                {/* SEARCH */}
                <input
                    type="text"
                    placeholder="Search by Order number, code..."
                    value={search}
                    onChange={(
                        e: ChangeEvent<HTMLInputElement>
                    ) =>
                        handleSearch(
                            e.target.value
                        )
                    }
                    className="w-full rounded-md border border-gray-300 px-4 py-2 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600 md:w-1/3"
                />
                <div className="flex items-center gap-4">
                    {/* ROW LIMIT */}
                    <select
                        value={limit}
                        onChange={(
                            e: ChangeEvent<HTMLSelectElement>
                        ) =>
                            handlePageLengthChange(
                                Number(
                                    e.target.value
                                )
                            )
                        }
                        className="rounded-md border border-gray-300 bg-white px-3 py-2 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        {[5, 10, 25, 50].map(
                            (num) => (
                                <option
                                    key={num}
                                    value={num}
                                >
                                    {num} / page
                                </option>
                            )
                        )}
                    </select>

                    {/* ADD */}
                    {hasPermission(permissions, "spare-purchase-list", "create") && (
                        <button
                            onClick={() =>
                                //  setPurchaseTypePopUp(true)
                                navigate(
                                    "/admin/spare-purchase-list/create"
                                )
                            }
                            className="flex items-center gap-2 rounded bg-[#509a6e] px-3 py-1.5 text-white shadow-sm transition-colors duration-200 hover:bg-green-800"
                        >
                            <CirclePlusIcon
                                size={14}
                            />
                            Add Purchase Order
                        </button>
                    )}

                </div>
            </div>


            {/* ================================= */}
            {/* TABLE */}
            {/* ================================= */}

            <Table
                headers={tableHeaders}
            >
                {loading ? (
                    <tr>
                        <td
                            colSpan={7}
                            className="py-6 text-center"
                        >
                            Loading purchase orders...
                        </td>
                    </tr>
                ) : purchaseOrders.length === 0 ? (
                    <tr>
                        <td
                            colSpan={7}
                            className="py-6 text-center">
                            No purchase orders found.
                        </td>
                    </tr>
                ) : (
                    purchaseOrders.map(
                        (purchaseOrder, index) => (

                            <TableRow
                                key={purchaseOrder._id}
                                index={(page - 1) * limit + index + 1}
                                row={purchaseOrder}
                                columns={[
                                    purchaseOrder.orderNumber,
                                    purchaseOrder.billTo?.supplier_name,
                                    purchaseOrder.orderDate,
                                    purchaseOrder.totalAmount,
                                    <StatusBadge status={purchaseOrder.status} />
                                ]}
                                actions={
                                    tableActions
                                }
                            />
                        )
                    )
                )}
            </Table>


            {/* ================================= */}
            {/* PAGINATION */}
            {/* ================================= */}

            <PaginationWrapper
                count={totalPages}
                page={page}
                from={from}
                to={to}
                total={total}
                onChange={(
                    _,
                    newPage
                ) =>
                    handlePageChange(
                        newPage
                    )
                }
                paginationVariant="outlined"
                paginationShape="rounded"
            />

            <DeleteConfirmationModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
                title="Confirm Deletion"
                message="Are you sure you want to delete this quotation?"
            >
            </DeleteConfirmationModal>

        </div>
    );
};


export default PurchaseSpareList;