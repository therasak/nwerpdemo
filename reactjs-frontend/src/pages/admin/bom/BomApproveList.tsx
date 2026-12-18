import {useEffect, useState} from "react";
import type {FC, ChangeEvent} from "react";
import {useNavigate, useSearchParams} from "react-router-dom";
import Constants from "@constants/api";
import axios from "axios";
import Table from "@components/admin/Table";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import { View,CircleChevronLeft} from "lucide-react";
import {toast} from "react-toastify";
import {useSelector} from "react-redux";
import TableRow from "@components/admin/TableRow";
// import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import type {PermissionAction} from "@models/permissions";
import {hasPermission} from "@utils/hasPermission";
import LoaderSpinner from "@components/admin/LoaderSpinner";
// import {useCurrencyFormatter} from "@hooks/useCurrencyFormatter";
import type {RootState} from "@store/index";
// import Switch from "@components/admin/Switch";
import ProfileCard from "@components/admin/ProfileImage";
import StatusBadge from "@components/admin/StatusBadge";
import type {BomStatus} from "./Bom";
import ReRevisionModal from "./ReRevisionModal";
// import ViewBomModal from "./ViewBOM";

// Default view is the approval queue; approved BOMs stay reachable for Re-Revision
const statusFilters = [
    {value: 'reviewed', label: 'Pending Approval'},
    {value: 'approved', label: 'Approved'},
    {value: 'reviewed,approved', label: 'All'},
];

// Define interfaces for nested and main objects
interface Brand {
    _id: string;
    brand_name: string;
}

interface Category {
    _id: string;
    category_name: string;
}

interface Product {
    _id: string;
    name: string;
    code: string;
    status: number;
    product_image: string;
    productImageUrl: string;
    selling_price: number;
    bomStatus: BomStatus;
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

const BomApproveList: FC = () => {
    // Hooks
    const navigate = useNavigate();
    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const [searchParams, setSearchParams] = useSearchParams();
    const [products, setProducts] = useState<Product[]>([]);
    const [pagination, setPagination] = useState<ProductPagination>({total: 0, page: 1, limit: 10, totalPages: 1});
    // const [itemToDelete, setItemToDelete] = useState<Product | null>(null);
    // const [isDeleteModalOpen, setDeleteModalOpen] = useState<boolean>(false);
    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const status = statusFilters.find((filter) => filter.value === searchParams.get('status'))?.value ?? 'reviewed';
    const [isLoading, setIsLoading] = useState<boolean>(false);
    // const [isDeleting, setIsDeleting] = useState<boolean>(false);
    const [revisionProduct, setRevisionProduct] = useState<Product | null>(null);


    const fetchProducts = async (search?: string, limit?: number, page?: number, bomStatus?: string) => {
        try {
            setIsLoading(true);

            const response = await axios.get(Constants.FETCH_PRODUCTS_URL, {
                params: {
                    search,
                    limit,
                    page,
                    category: "Final Goods",  // Add category filter parameter
                    bomStatus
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
        fetchProducts(search, limit, page, status);
    }, [search, limit, page, status]);

    // Handlers for search and pagination controls
    const handleSearch = (keyword: string) => {
        setSearchParams({search: keyword, limit: String(limit), page: '1', status});
    };

    const handlePageLengthChange = (newLimit: number) => {
        setSearchParams({search, limit: String(newLimit), page: '1', status});
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({search, limit: String(limit), page: String(newPage), status});
    };

    const handleStatusChange = (newStatus: string) => {
        setSearchParams({search, limit: String(limit), page: '1', status: newStatus});
    };

    // Action handlers
    // const handleEditClick = (product: Product) => {
    //     navigate(`/admin/bom-approve/edit/${product._id}`);
    // };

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

      const handleApproveClick = async (product: Product) => {
        if (product.bomStatus === 'approved') {
            toast.info("This BOM is already approved.");
            return;
        }
        try {
            const response = await axios.get(
                `${Constants.GET_BOM}/check/${product._id}`,
                {headers: {Authorization: `Bearer ${token}`}}
            );

            // Carry the current list filters/page so the approve page can return here
            const listQuery = searchParams.toString();

            navigate(`/admin/bom-approve/approve${listQuery ? `?${listQuery}` : ''}`, {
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
            label: 'Approve',
            icon: <View size={14} />,
            onClick: (item: Product) => handleApproveClick(item)
        },
        // {
        //     label: 'Edit',
        //     icon: <Edit size={14} />,
        //     onClick: (item: Product) => {handleEditClick(item)}
        // },
        // {
        //     label: 'Delete',
        //     icon: <Trash2Icon size={14} />,
        //     onClick: (item: Product) => {handleDeleteClick(item)}
        // },
        {
            label: 'Re-Revision',
            icon: <CircleChevronLeft size={14} />,
            onClick: (item: Product) => setRevisionProduct(item)
        }
    ]


    const tableHeaders = ["#", "Product", "Status", "Actions"];
    const restrictedActions = ['edit', 'delete'];
    const allowedActions = tableActions.filter((action) => {
        const actionKey = action.label.toLowerCase() as PermissionAction;

        if (!restrictedActions.includes(actionKey)) {
            return true;
        }

        return hasPermission(permissions, 'bom-approve', actionKey);
    });
    if (allowedActions.length === 0) {
        tableHeaders.pop();
    }



    // const confirmDelete = async () => {
    //     if (!itemToDelete) return;
    //     try {
    //         setIsDeleting(true);
    //         await axios.delete(`${Constants.DELETE_PRODUCT_URL}/${itemToDelete._id}`, {
    //             headers: {Authorization: `Bearer ${token}`},
    //         });
    //         toast.success('Product deleted successfully');
    //         fetchProducts(search, limit, page); // Refetch current page
    //         setDeleteModalOpen(false);
    //         setItemToDelete(null);
    //     } catch (error) {
    //         console.error('Failed to delete product:', error);
    //         toast.error('Failed to delete product.');
    //     } finally {
    //         setIsDeleting(false);
    //     }
    // };

    // Calculate display range for pagination text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);


    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">Bill of Materials Approve</h1>

            </div>

            <div className="flex flex-col md:flex-row justify-between gap-4">
                <input
                    type="text"
                    placeholder="Search by name, code, brand, category..."
                    value={search}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => handleSearch(e.target.value)}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-1/3    focus:outline-none focus:ring-2 focus:ring-purple-600 text-gray-950"
                />
                <div className="flex gap-2">
                    <select
                        value={status}
                        onChange={(e: ChangeEvent<HTMLSelectElement>) => handleStatusChange(e.target.value)}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white  text-gray-950   focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        {statusFilters.map((filter) => <option key={filter.value} value={filter.value}>{filter.label}</option>)}
                    </select>
                    <select
                        value={limit}
                        onChange={(e: ChangeEvent<HTMLSelectElement>) => handlePageLengthChange(Number(e.target.value))}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white  text-gray-950   focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        {[10, 25, 50].map((num) => <option key={num} value={num}>{num} / page</option>)}
                    </select>
                </div>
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
                        actions={allowedActions.length > 0 ? allowedActions : undefined}
                    />
                ))
                }
                {!isLoading && products.length === 0 && <tr><td colSpan={7} className="text-center py-4">No BOMs found.</td></tr>}

                {isLoading && (
                    <tr key="table-loader">
                        <td className="text-center py-2 text-gray-950  font-semibold" colSpan={7}>
                            <LoaderSpinner />
                        </td>
                    </tr>
                )}
            </Table>

            {revisionProduct && (
                <ReRevisionModal
                    product={revisionProduct}
                    onClose={() => setRevisionProduct(null)}
                    onDone={() => {
                        setRevisionProduct(null);
                        fetchProducts(search, limit, page, status); // Stay on the current page after re-revision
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
            {/* <DeleteConfirmationModal
                isOpen={isDeleteModalOpen}
                onClose={() => setDeleteModalOpen(false)}
                onConfirm={confirmDelete}
                title="Confirm Deletion"
                message="Are you sure you want to delete this product?"
                isDeleting={isDeleting}
            >
            </DeleteConfirmationModal> */}

        </div>
    );
};

export default BomApproveList;