import { useEffect, useState, type FC } from "react";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import axios from "axios";
import Constants from "@constants/api";
import { toast } from "react-toastify";
import type { RootState } from "@store/index";
import { useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Edit, View, Trash2Icon } from "lucide-react";
// import type {Product} from "@models/inventory";
// import {CirclePlusIcon, Edit, View, Trash2Icon} from "lucide-react";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import ProfileCard from "@components/admin/ProfileImage";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import ViewWorkflowModal from "./WorkFlowChartView";
import type { PermissionAction } from "@models/permissions";
import { hasPermission } from "@utils/hasPermission";

type ProductData = {
    _id: string;
    name: string;
    code: string;
    supplier_part_number: string;
    model: string,
    category: {
        category_name: string;
    };
};

interface ProductPagination {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const WorkFlowChart: FC = () => {

    const navigate = useNavigate();

    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];

    const [products, setProducts] = useState<ProductData[]>([]);
    const [_isLoading, setIsLoading] = useState<boolean>(false);

    const [searchParams, setSearchParams] = useSearchParams();

    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const [pagination, setPagination] = useState<ProductPagination>({ total: 0, page: 1, limit: 10, totalPages: 1 });

    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    const [isDeleteModalOpen, setDeleteModalOpen] = useState<boolean>(false);
    const [isDeleting, setIsDeleting] = useState<boolean>(false);
    const [itemToDelete, setItemToDelete] = useState<ProductData | null>(null);

    const [viewingProduct, setViewingProduct] = useState<ProductData | null>(null);
    const [isViewModalOpen, setIsViewModalOpen] = useState<boolean>(false);
    const [workflowData, setWorkflowData] = useState<any>(null);
    const [isLoadingWorkflow, setIsLoadingWorkflow] = useState<boolean>(false);

    // Fetch products from API
    const fetchProducts = async (search?: string, limit?: number, page?: number) => {
        try {
            setIsLoading(true);

            const response = await axios.get(Constants.FETCH_PRODUCTS_URL, {
                params: { search, limit, page, category: "Final Goods" },
                headers: { Authorization: `Bearer ${token}` },
            });

            const allProducts = response.data?.data?.products || [];
            setProducts(allProducts);
            setPagination(response.data?.data?.pagination || {});

        } catch (error) {
            console.error("Error fetching products:", error);
            toast.error("Failed to fetch products.");
        } finally {
            setIsLoading(false);
        }
    };

    // Add dependencies to useEffect
    useEffect(() => {
        if (token) {
            fetchProducts(search, limit, page);
        }
    }, [search, limit, page, token]);

    const handleEditClick = (product: ProductData) => {
        navigate(`/admin/work-flow-chart/edit/${product._id}`);
    };

    const handleDeleteClick = (product: ProductData) => {
        setItemToDelete(product);
        setDeleteModalOpen(true);
    };

    const confirmDelete = async () => {
        if (!itemToDelete) return;
        try {
            setIsDeleting(true);
            await axios.delete(`${Constants.DELETE_PRODUCT_URL}/${itemToDelete._id}`, {
                headers: { Authorization: `Bearer ${token}` },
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

    const handleViewClick = async (product: ProductData) => {
        setViewingProduct(product);
        setIsLoadingWorkflow(true);
        setIsViewModalOpen(true);

        try {
            const response = await axios.get(
                `${Constants.GET_WORKFLOW_DATA}/${product._id}`,
                {
                    headers: { Authorization: `Bearer ${token}` }
                }
            );

            setWorkflowData(response.data.data);
        } catch (error) {
            console.error("Failed to fetch workflow:", error);
            toast.error("Failed to load workflow data.");
            setWorkflowData(null);
        } finally {
            setIsLoadingWorkflow(false);
        }
    };

    // Define actions for each row
    const actions = [
        {
            label: "View",
            onClick: (item: ProductData) => { handleViewClick(item) },
            icon: <View size={14} />,
        },
        {
            label: "Edit",
            onClick: (item: ProductData) => { handleEditClick(item) },
            icon: <Edit size={14} />,
        },
        {
            label: "Delete",
            onClick: (item: ProductData) => { handleDeleteClick(item) },
            icon: <Trash2Icon size={14} />,
        },
    ];

    const headers = ["#", "Product", "Action"];

    const restrictedActions = ['edit', 'delete'];
    const allowedActions = actions.filter((action) => {
        const actionKey = action.label.toLowerCase() as PermissionAction;

        if (!restrictedActions.includes(actionKey)) {
            return true;
        }

        return hasPermission(permissions, 'work-flow-chart', actionKey);
    });
    if (allowedActions.length === 0) {
        headers.pop();
    }


    const handlePageChange = (newPage: number) => {
        setSearchParams({ search, limit: String(limit), page: String(newPage) });
    };

    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearchParams({
            search: e.target.value,
            limit: String(limit),
            page: '1'
        });
    };

    const handleLimitChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setSearchParams({
            search,
            limit: e.target.value,
            page: '1'
        });
    };

    return (
        <div className="p-4">
            <h2 className="text-2xl font-bold mb-4">Work Flow Chart</h2>

            {/* SEARCH + LIMIT */}
            <div className="flex justify-between mb-4 gap-4">
                <input
                    type="text"
                    placeholder="Search MRIN..."
                    value={search}
                    onChange={handleSearchChange}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />

                <select
                    value={limit}
                    onChange={handleLimitChange}
                    className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                >
                    {[10, 25, 50].map((n) => (
                        <option key={n} value={n} >
                            {n} / page
                        </option>
                    ))}
                </select>
            </div>

            <Table headers={headers}>
                {products.map((product, index) => (
                    <TableRow<ProductData>
                        key={product._id}
                        index={index + from}
                        row={product}
                        columns={[
                            <ProfileCard
                                // imageUrl={product.productImageUrl}
                                name={product.name ?? ""}
                                email={product.code ?? ""}
                            />,
                        ]}
                        actions={allowedActions.length > 0 ? allowedActions : undefined}
                    />
                ))}
            </Table>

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

            <ViewWorkflowModal
                isOpen={isViewModalOpen}
                onClose={() => setIsViewModalOpen(false)}
                workflowData={workflowData}
                productName={viewingProduct || null}
                isLoading={isLoadingWorkflow}
            />

        </div>
    );
};

export default WorkFlowChart;