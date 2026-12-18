import {useEffect, useState} from "react";
import type {FC, ChangeEvent} from "react";
import {useNavigate, useSearchParams} from "react-router-dom";
import Constants from "@constants/api";
import axios from "axios";
import Table from "@components/admin/Table";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import {CirclePlusIcon, Edit, Trash2Icon, TvMinimal} from "lucide-react";
import {toast} from "react-toastify";
import {useSelector} from "react-redux";
import TableRow from "@components/admin/TableRow";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import type {PermissionAction} from "@models/permissions";
import {hasPermission} from "@utils/hasPermission";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import {useCurrencyFormatter} from "@hooks/useCurrencyFormatter";
import type {RootState} from "@store/index";
import Switch from "@components/admin/Switch";
import ProfileCard from "@components/admin/ProfileImage";
import {useDebounce} from "@hooks/useDebounce";
// import SmartDropdown from "@components/admin/SmartDropdown";

// Define interfaces for nested and main objects
interface Brand {
    _id: string;
    brand_name: string;
}

interface Category {
    _id: string;
    id: string;
    category_name: string;
    name: string;
}

interface Product {
    _id: string;
    name: string;
    code: string;
    product_image: string;
    productImageUrl: string;
    selling_price: number;
    status: boolean;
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

const ProductList: FC = () => {
    // Hooks
    const navigate = useNavigate();
    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const [searchParams, setSearchParams] = useSearchParams();
    const [allCategory, setAllCategory] = useState<Category[]>([])

    // State
    const [products, setProducts] = useState<Product[]>([]);
    const [pagination, setPagination] = useState<ProductPagination>({total: 0, page: 1, limit: 10, totalPages: 1});
    const [itemToDelete, setItemToDelete] = useState<Product | null>(null);
    const [isDeleteModalOpen, setDeleteModalOpen] = useState<boolean>(false);

    // Get params from URL
    // const [filterCatergory, setFilterCatergory] = useSearchParams();
    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const category_id = searchParams.get('category_id') || '';

    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isDeleting, setIsDeleting] = useState<boolean>(false);
    const {format} = useCurrencyFormatter();
    const [categorySearchInput] = useState<string>('');
    const debouncedCategorySearch = useDebounce(categorySearchInput, 500);
    const [selectedCategory, setSelectedCategory] = useState<string>('');




    // Fetch The categrory For Filter by category
    useEffect(() => {
        const fetchCategoriesByQuery = async () => {
            const headers = {'Authorization': `Bearer ${token}`};
            try {
                const response = await axios.get(`${Constants.FETCH_PRODUCT_CATEGORIES_URL}?search=${debouncedCategorySearch}`, {headers});
                const formattedCategories = response.data.data.map((category: any) => ({
                    id: category.id,
                    name: category.categoryName
                }));
                setAllCategory(formattedCategories);
            } catch (error) {
                console.error("Failed to fetch categories:", error);
                toast.error("Failed to load required data for the form.");
            }
        }
        fetchCategoriesByQuery();
    }, [debouncedCategorySearch]);



    // Fetch products based on URL params
    const fetchProducts = async (search?: string, limit?: number, page?: number) => {
        try {
            setIsLoading(true);
            const response = await axios.get(Constants.FETCH_PRODUCTS_URL, {
                params: {search, limit, page, category_id},
                headers: {'Authorization': `Bearer ${token}`}
            });
            setProducts(response.data.data.products || []);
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
    }, [search, limit, page, category_id]);

    // Handlers for search and pagination controls
    const handleSearch = (keyword: string) => {
        setSearchParams({search: keyword, limit: String(limit), page: '1'});
    };

    const handlePageLengthChange = (newLimit: number) => {
        setSearchParams({search, limit: String(newLimit), page: '1'});
    };

    const handleFilterByCatergory = (category: string) => {
        setSearchParams({
            search,
            limit: String(limit),
            page: '1',
            category_id: category
        });

    };

    useEffect(() => {
        setSelectedCategory(category_id);
    }, [category_id]);

    const handlePageChange = (newPage: number) => {
        setSearchParams({search, limit: String(limit), page: String(newPage), category_id});
    };

    // Action handlers
    const handleEditClick = (product: Product) => {
        navigate(`/admin/products/edit/${product._id}`);
    };

    const handleDeleteClick = (product: Product) => {
        setItemToDelete(product);
        setDeleteModalOpen(true);
    };

    const tableActions = [
        {
            label: 'Edit',
            icon: <Edit size={14} />,
            onClick: (item: Product) => {handleEditClick(item)}
        },
        {
            label: 'Delete',
            icon: <Trash2Icon size={14} />,
            onClick: (item: Product) => {handleDeleteClick(item)}
        }
    ]
    const tableHeaders = ["#", "Product", "Category", "Price", "Status", "Actions"];
    const restrictedActions = ['edit', 'delete'];
    const allowedActions = tableActions.filter((action) => {
        const actionKey = action.label.toLowerCase() as PermissionAction;

        if (!restrictedActions.includes(actionKey)) {
            return true;
        }

        return hasPermission(permissions, 'product-services', actionKey);
    });
    if (allowedActions.length === 0) {
        tableHeaders.pop();
    }

    const handleStausChange = async (id: string, status: boolean) => {
        const productToUpdate = products.find((product) => product._id === id);
        if (productToUpdate) {
            setProducts((prevProducts) => {
                return prevProducts.map((product) => {
                    if (product._id === id) {
                        return {...product, status};
                    }
                    return product;
                });
            });
            try {
                setIsLoading(true);
                const productPayload = {...productToUpdate, status};
                await axios.put(`${Constants.UPDATE_PRODUCT_URL}/${id}`, productPayload, {
                    headers: {Authorization: `Bearer ${token}`},
                });
                toast.success('Product status updated successfully');
            } catch (error) {
                console.error('Failed to update product status:', error);
                toast.error('Failed to update product status.');
            } finally {
                setIsLoading(false);
            }
        }
    }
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
        <div className="space-y-4 overflow-hidden">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-950 ">Products</h1>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => navigate('/admin/display-all-products')}
                        className="bg-[#0b13a2] hover:bg-[#080e72] text-white px-3 py-1.5  rounded shadow-sm transition-colors duration-200 flex items-center gap-2"
                    >
                        <TvMinimal size={14} />Display Products
                    </button>
                    {hasPermission(permissions, 'product-services', 'create') &&
                        <button
                            onClick={() => navigate('/admin/products/new')}
                            className="bg-[#509a6e] hover:bg-green-800 text-white px-3 py-1.5 rounded shadow-sm transition-colors duration-200 flex items-center gap-2"
                        >
                            <CirclePlusIcon size={14} /> New Product
                        </button>
                    }
                </div>
            </div>

            <div className="flex flex-col md:flex-row justify-between gap-4">
                <input
                    type="text"
                    placeholder="Search by name, brand, category..."
                    value={search}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => handleSearch(e.target.value)}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-1/3    focus:outline-none focus:ring-2 focus:ring-purple-600 text-gray-950"
                />


                <div className="flex flex-row gap-2">


                    <select
                        value={selectedCategory}
                        onChange={(e) => handleFilterByCatergory(e.target.value)}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white  text-gray-950   focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                        <option value="">All Categories</option>
                        {allCategory.map((val) => (
                            <option key={val.id} value={val.id}>
                                {val.name}
                            </option>
                        ))}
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
                                imageUrl={product.productImageUrl}
                                name={product.name ?? ""}
                                email={product.code ?? ""}
                            />,
                            // <p className="capitalize">{product.brand?.brand_name || 'N/A'}</p>,
                            <p className="capitalize">{product.category?.category_name || 'N/A'}</p>,
                            format(product.selling_price),
                            <Switch name={`status-${product._id}`} checked={product.status} onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleStausChange(product._id, e.target.checked)} disabled={!hasPermission(permissions, 'product-services', 'edit')} />,
                        ]}
                        actions={allowedActions.length > 0 ? allowedActions : undefined}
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

export default ProductList;