import {useEffect, useState} from "react";
import type {FC, ChangeEvent} from "react";
import {useNavigate, useSearchParams} from "react-router-dom";
import Constants from "@constants/api";
import axios from "axios";
import Table from "@components/admin/Table";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import {CircleChevronLeft, Edit, View} from "lucide-react";
import {toast} from "react-toastify";
import {useSelector} from "react-redux";
import TableRow from "@components/admin/TableRow";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import type {PermissionAction} from "@models/permissions";
import {hasPermission} from "@utils/hasPermission";
import LoaderSpinner from "@components/admin/LoaderSpinner";
// import {useCurrencyFormatter} from "@hooks/useCurrencyFormatter";
import type {RootState} from "@store/index";
// import Switch from "@components/admin/Switch";
import ProfileCard from "@components/admin/ProfileImage";
import StatusBadge from "@components/admin/StatusBadge";
import ReRevisionModal from "./ReRevisionModal";
// import ViewBomModal from "./ViewBOM";

// Define interfaces for nested and main objects
interface Brand {
    _id: string;
    brand_name: string;
}

interface Category {
    _id: string;
    category_name: string;
}

// Mirrors BOM_STATUS in nodejs-backend/utils/bomStatus.js
export type BomStatus = 'not_created' | 'created' | 'reviewed' | 'approved' | 'revision';

interface Product {
    _id: string;
    bomStatus: BomStatus;
    name: string;
    code: string;
    status: number;
    product_image: string;
    productImageUrl: string;
    selling_price: number;
    // status: boolean;
    brand: Brand | null;
    category: Category | null;
}

// Interface for pagination data from the API
interface ProductPagination {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}



// In Bom.tsx, update your RawMaterial interface:
export interface RawMaterial {
    _id: string;
    material_id: {
        _id: string;
        name: string;
        selling_price: number;
        unit: string;
        code: string;
        color: string;
        supplier_part_number: string;
        description: string;
    };
    quantity: number;
    supplier: string;
    supplier_id: string; // Add this to match ViewBomModal
}

export interface BOM {
    _id: string;
    final_good: string;
    raw_materials: RawMaterial[];
    bom_id: number;
    createdAt: string;
    updatedAt: string;
    __v?: number;
}

const Bom: FC = () => {
    // Hooks
    const navigate = useNavigate();
    const {token, user} = useSelector((state: RootState) => state.auth);
    const isAdmin = user?.user_type === 1;
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const [searchParams, setSearchParams] = useSearchParams();
    const [products, setProducts] = useState<Product[]>([]);
    const [pagination, setPagination] = useState<ProductPagination>({total: 0, page: 1, limit: 10, totalPages: 1});
    const [itemToDelete, setItemToDelete] = useState<Product | null>(null);
    const [isDeleteModalOpen, setDeleteModalOpen] = useState<boolean>(false);
    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isDeleting, setIsDeleting] = useState<boolean>(false);
    const [isOpenNotify, setIsOpenNotify] = useState<boolean>(false);
    const [toEmail, setToEmail] = useState("");
    const [isSendingMail, setIsSendingMail] = useState(false);
    const [revisionProduct, setRevisionProduct] = useState<Product | null>(null);


    const fetchProducts = async (search?: string, limit?: number, page?: number) => {
        try {
            setIsLoading(true);

            const response = await axios.get(Constants.FETCH_PRODUCTS_URL, {
                params: {
                    search,
                    limit,
                    page,
                    category: "Final Goods"  // Add category filter parameter
                },
                headers: {Authorization: `Bearer ${token}`},
            });

            // No need to filter on frontend anymore
            const finalGoodsProducts = response.data.data.products || [];
            setProducts(finalGoodsProducts);
            setPagination(response.data.data.pagination);

        } catch (error) {
            console.error("Error fetching products:", error);
            toast.error("Failed to fetch products.");
        } finally {
            setIsLoading(false);
        }
    };

    // Effect to fetch data when URL params change
    useEffect(() => {
        fetchProducts(search, limit, page);
    }, [search, limit, page]);

    // Handlers for search and pagination controls
    const handleSearch = (keyword: string) => {
        setSearchParams({search: keyword, limit: String(limit), page: '1'});
    };

    const handlePageLengthChange = (newLimit: number) => {
        setSearchParams({search, limit: String(newLimit), page: '1'});
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({search, limit: String(limit), page: String(newPage)});
    };

    // Action handlers
    const handleEditClick = (product: Product) => {
        // Admins can correct an approved BOM in place; everyone else goes through Re-Revision
        if (product.bomStatus === 'approved' && !isAdmin) {
            toast.info("This BOM is approved. Use Re-Revision before editing it.");
            return;
        }
        // Carry the current list filters/page so the form can return to this exact page
        const listQuery = searchParams.toString();
        navigate(`/admin/bom/edit/${product._id}${listQuery ? `?${listQuery}` : ''}`);
    };

    // const handleDeleteClick = (product: Product) => {
    //     setItemToDelete(product);
    //     setDeleteModalOpen(true);
    // };



    const handleViewClick = async (product: Product) => {
        try {
            const response = await axios.get(
                `${Constants.GET_BOM}/check/${product._id}`,
                {headers: {Authorization: `Bearer ${token}`}}
            );

            console.log("BOM Data:", product); // Log the BOM data for debugging

            navigate('/admin/bom/view', {
                state: {
                    bomData: response.data,
                    productData: product,
                }
            });

        } catch (error) {
            console.error("Failed to fetch BOM:", error);
            toast.error("Failed to load BOM data.");
        } finally {
            // setIsLoadingBom(false);
        }
    };


    // const handleView=()
    const tableActions = [
        {
            label: 'View',
            icon: <View size={14} />,
            onClick: (item: Product) => handleViewClick(item)
        },
        {
            label: 'Edit',
            icon: <Edit size={14} />,
            onClick: (item: Product) => {handleEditClick(item)}
        },
        {
            label: 'Notify',
            icon: <Edit size={14} />,
            onClick: () => setIsOpenNotify(true),
        },
        // {
        //     label: 'Delete',
        //     icon: <Trash2Icon size={14} />,
        //     onClick: (item: Product) => {handleDeleteClick(item)}
        // }
    ]

    const handleSendNotify = async () => {
        try {
            setIsSendingMail(true);

            const response = await axios.post(
                `${Constants.SEND_MAIL_NOTIFICATION}`,
                {
                    to: toEmail,
                    subject: "BOM Process Completed",
                    message:
                        "The BOM process has been completed. You can proceed with the next process.",
                },
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            if (response.data.success) {
                toast.success("Mail sent successfully");
                setIsOpenNotify(false);
                setToEmail("");
            }
        } catch (error) {
            console.error("Failed to send mail:", error);
            toast.error("Failed to send mail");
        } finally {
            setIsSendingMail(false);
        }
    };


    const tableHeaders = ["#", "Product", "Status", "Actions"];
    const restrictedActions = ['edit', 'delete'];
    const allowedActions = tableActions.filter((action) => {
        const actionKey = action.label.toLowerCase() as PermissionAction;

        if (!restrictedActions.includes(actionKey)) {
            return true;
        }

        return hasPermission(permissions, 'bom', actionKey);
    });
    if (allowedActions.length === 0) {
        tableHeaders.pop();
    }

    // Re-Revision reopens an approved BOM; offer it to the same users who can do it on the BOM Approve page
    const canReRevise = hasPermission(permissions, 'bom-approve', 'view');
    const reRevisionAction = {
        label: 'Re-Revision',
        icon: <CircleChevronLeft size={14} />,
        onClick: (item: Product) => setRevisionProduct(item)
    };
    const rowActions = (product: Product) =>
        canReRevise && product.bomStatus === 'approved' ? [...allowedActions, reRevisionAction] : allowedActions;


    const confirmDelete = async () => {
        if (!itemToDelete) return;
        try {
            setIsDeleting(true);
            await axios.delete(`${Constants.DELETE_PRODUCT_URL}/${itemToDelete._id}`, {
                headers: {Authorization: `Bearer ${token}`},
            });
            toast.success('Product deleted successfully');
            fetchProducts(search, limit, page); // Refetch current page
            setDeleteModalOpen(false);
            setItemToDelete(null);
        } catch (error) {
            console.error('Failed to delete product:', error);
            toast.error('Failed to delete product.');
        } finally {
            setIsDeleting(false);
        }
    };

    // Calculate display range for pagination text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);



    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">Bill of Materials</h1>

            </div>

            <div className="flex flex-col md:flex-row justify-between gap-4">
                <input
                    type="text"
                    placeholder="Search by name, code, brand, category..."
                    value={search}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => handleSearch(e.target.value)}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-1/3    focus:outline-none focus:ring-2 focus:ring-purple-600 text-gray-950"
                />
                <select
                    value={limit}
                    onChange={(e: ChangeEvent<HTMLSelectElement>) => handlePageLengthChange(Number(e.target.value))}
                    className="border border-gray-300 px-3 py-2 rounded-md bg-white  text-gray-950   focus:outline-none focus:ring-2 focus:ring-purple-600"
                >
                    {[10, 25, 50].map((num) => <option key={num} value={num}>{num} / page</option>)}
                </select>
            </div>
            <Table headers={tableHeaders}>
                {!isLoading && products && products.map((product, index) => (
                    <TableRow
                        key={product._id}
                        index={index + from}
                        row={product}
                        columns={[
                            <ProfileCard
                                name={product.name ?? ""}
                                email={product.code ?? ""}
                            />,
                            <StatusBadge status={product.bomStatus} />,

                        ]}
                        actions={allowedActions.length > 0 ? rowActions(product) : undefined}
                    />
                ))
                }
                {!isLoading && products.length === 0 && <tr><td colSpan={7} className="text-center py-4">No products found.</td></tr>}

                {isLoading && (
                    <tr key="table-loader">
                        <td className="text-center py-2 text-gray-950  font-semibold" colSpan={7}>
                            <LoaderSpinner />
                        </td>
                    </tr>
                )}
            </Table>

            {/* Notification mail Popup */}
            {isOpenNotify && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
                    <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">

                        <div className="mb-4 flex items-center justify-between">
                            <h2 className="text-lg font-semibold">
                                Send Notification
                            </h2>

                            <button
                                type="button"
                                onClick={() => setIsOpenNotify(false)}
                                className="text-gray-500 hover:text-gray-700"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="mb-4">
                            <label className="mb-1 block text-sm font-medium text-gray-700">
                                To Email
                            </label>

                            <input
                                type="email"
                                value={toEmail}
                                onChange={(e) => setToEmail(e.target.value)}
                                placeholder="Enter email address"
                                className="w-full rounded-md border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
                            />
                        </div>

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setIsOpenNotify(false)}
                                className="rounded-md border px-4 py-2"
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                onClick={handleSendNotify}
                                disabled={isSendingMail || !toEmail}
                                className="rounded-md bg-blue-600 px-4 py-2 text-white disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isSendingMail ? "Sending..." : "Send"}
                            </button>
                        </div>

                    </div>
                </div>
            )}

            {revisionProduct && (
                <ReRevisionModal
                    product={revisionProduct}
                    onClose={() => setRevisionProduct(null)}
                    onDone={() => {
                        setRevisionProduct(null);
                        fetchProducts(search, limit, page); // Stay on the current page after re-revision
                    }}
                />
            )}

            <PaginationWrapper
                count={pagination.totalPages}
                page={page}
                from={from}
                to={to}
                total={pagination.total}
                onChange={(_, newPage) => handlePageChange(newPage)}
                paginationVariant="outlined"
                paginationShape="rounded"
            />
            <DeleteConfirmationModal
                isOpen={isDeleteModalOpen}
                onClose={() => setDeleteModalOpen(false)}
                onConfirm={confirmDelete}
                title="Confirm Deletion"
                message="Are you sure you want to delete this product?"
                isDeleting={isDeleting}
            >
            </DeleteConfirmationModal>

        </div>
    );
};

export default Bom;