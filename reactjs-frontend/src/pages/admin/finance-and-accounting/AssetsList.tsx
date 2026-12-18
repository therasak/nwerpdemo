import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import Constants from '@constants/api';
import { ASSET_CATEGORIES } from '@constants/assetCategories';
import axios from 'axios';
import { useSelector } from 'react-redux';
import { hasPermission } from "@utils/hasPermission";
import type { Asset } from '@models/assets';
import type { RootState } from '@store/index';
import { CirclePlusIcon, Edit, Trash2, Eye, X, CalendarIcon, DownloadIcon } from 'lucide-react';
import DeleteConfirmationModal from '@components/admin/DeleteConfirmationModal';
import PaginationWrapper from '@components/admin/PaginationWrapper';
import LoaderSpinner from '@components/admin/LoaderSpinner';
import { format as formatDateFn, subMonths } from 'date-fns';
import useDateFormatter from '@hooks/useDateFormatter';

interface Pagination {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

interface AssetResponse {
    success: boolean;
    data: Asset[];
    pagination: Pagination;
}

interface FilterParams {
    search?: string;
    limit?: number;
    page?: number;
    startDate?: string;
    endDate?: string;
    category?: string;
}

export default function AssetsList() {
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);

    const permissions = systemSettings?.permissions || [];
    const { formatDate } = useDateFormatter();

    const [assets, setAssets] = useState<Asset[]>([]);
    const [loading, setLoading] = useState(true);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [selectedAssetId, setSelectedAssetId] = useState<number | null>(null);
    const [showViewModal, setShowViewModal] = useState(false);
    const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);

    // Pagination and Filter States
    const [pagination, setPagination] = useState<Pagination>({
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1
    });
    const [filterParams, setFilterParams] = useState<FilterParams>({
        search: '',
        limit: 10,
        page: 1,
        category: ''
    });

    // Date range parameters (default to last 1 month)
    const [startDate, setStartDate] = useState<string>(
        formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd')
    );
    const [endDate, setEndDate] = useState<string>(
        formatDateFn(new Date(), 'yyyy-MM-dd')
    );

    // Download states
    const [showDownloadConfirm, setShowDownloadConfirm] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);

    const navigate = useNavigate();

    useEffect(() => {
        setFilterParams(prev => ({
            ...prev,
            startDate,
            endDate,
            page: 1
        }));
    }, []);

    useEffect(() => {
        fetchAssets();
    }, [filterParams]);

    const fetchAssets = async () => {
        try {
            setLoading(true);

            const response = await axios.get<AssetResponse>(Constants.GET_ALL_ASSETS_URL, {
                params: filterParams,
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            if (response.data.success) {
                setAssets(response.data.data);
                setPagination(response.data.pagination);
            } else {
                setAssets(response.data.data || []);
            }
        } catch (error) {
            console.error("Error fetching assets:", error);
            toast.error("Failed to load assets");
        } finally {
            setLoading(false);
        }
    };

    const handleFilterChange = (key: string, value: string | number) => {
        setFilterParams({ ...filterParams, [key]: value, page: 1 });
    };

    const handleStartDateChange = (date: string) => {
        setStartDate(date);
        handleFilterChange('startDate', date);
    };

    const handleEndDateChange = (date: string) => {
        setEndDate(date);
        handleFilterChange('endDate', date);
    };

    const handleLastMonthClick = () => {
        const newStartDate = formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd');
        const newEndDate = formatDateFn(new Date(), 'yyyy-MM-dd');
        setStartDate(newStartDate);
        setEndDate(newEndDate);
        setFilterParams({
            ...filterParams,
            startDate: newStartDate,
            endDate: newEndDate,
            page: 1
        });
    };

    const handleDeleteClick = (id: number) => {
        setSelectedAssetId(id);
        setShowDeleteModal(true);
    };

    const confirmDelete = async () => {
        if (!selectedAssetId) return;

        try {
            setDeletingId(selectedAssetId);

            await axios.delete(`${Constants.DELETE_ASSET_URL}/${selectedAssetId}`, {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            toast.success("Asset deleted successfully");
            setShowDeleteModal(false);
            setSelectedAssetId(null);
            await fetchAssets();
        } catch (error) {
            console.error("Error deleting asset:", error);
            toast.error("Failed to delete asset");
        } finally {
            setDeletingId(null);
        }
    };

    const handleEdit = (id: number) => {
        navigate(`/admin/assets/edit/${id}`);
    };

    const handleAdd = () => {
        navigate('/admin/assets/add');
    };

    const handleView = (asset: Asset) => {
        setSelectedAsset(asset);
        setShowViewModal(true);
    };

    const handleDownloadReport = async () => {
        try {
            setIsDownloading(true);

            const params = new URLSearchParams({
                ...(filterParams.search && { search: filterParams.search }),
                ...(filterParams.category && { category: filterParams.category }),
                ...(startDate && { startDate }),
                ...(endDate && { endDate }),
            });

            const response = await axios.get(
                `${Constants.GET_ASSETS_DOWNLOAD_URL}?${params.toString()}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                    responseType: 'blob'
                }
            );

            // Create a download link
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;

            // Extract filename from Content-Disposition header if available
            const contentDisposition = response.headers['content-disposition'];
            let filename = `assets-report-${new Date().toISOString().split('T')[0]}.xlsx`;

            if (contentDisposition) {
                const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
                if (filenameMatch && filenameMatch[1]) {
                    filename = filenameMatch[1].replace(/['"]/g, '');
                }
            }

            link.setAttribute('download', filename);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);

            toast.success('Report downloaded successfully');
            setShowDownloadConfirm(false);
        } catch (error) {
            console.error('Error downloading report:', error);
            toast.error('Failed to download report');
        } finally {
            setIsDownloading(false);
            setShowDownloadConfirm(false);
        }
    };

    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    if (loading && assets.length === 0) {
        return (
            <div className="flex justify-center items-center h-64">
                <LoaderSpinner />
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center mb-6">
                <h1 className="text-2xl font-bold text-gray-800">Assets List</h1>
                <div className="flex items-center gap-3">
                    {hasPermission(permissions, 'assets', 'view') && (
                        <button
                            onClick={() => setShowDownloadConfirm(true)}
                            className="bg-gray-500 hover:bg-gray-600 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2"
                            disabled={isDownloading}
                        >
                            <DownloadIcon size={14} /> Download Report
                        </button>
                    )}
                    {hasPermission(permissions, 'assets', 'create') && (
                        <button
                            onClick={handleAdd}
                            className="bg-[#2baf5a] hover:bg-green-800 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2"
                        >
                            <CirclePlusIcon size={14} /> Add New Asset
                        </button>
                    )}
                </div>
            </div>

            {/* Search and Filters */}
            <div className="flex flex-wrap justify-between items-center gap-3">
                <div className="flex flex-wrap items-center gap-3">
                    <input
                        type="text"
                        placeholder="Search..."
                        value={filterParams.search || ''}
                        onChange={(e) => handleFilterChange('search', e.target.value)}
                        className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64  text-gray-950  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                    />

                    <select
                        value={filterParams.category || ''}
                        onChange={(e) => handleFilterChange('category', e.target.value)}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent capitalize"
                    >
                        <option value="">All Categories</option>
                        {ASSET_CATEGORIES.map((cat) => (
                            <option key={cat.value} value={cat.value}>{cat.label}</option>
                        ))}
                    </select>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                        <CalendarIcon size={18} className="text-gray-500" />
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => handleStartDateChange(e.target.value)}
                            className="border border-gray-300 rounded-md px-3 py-2 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                        <span className="text-gray-500">to</span>
                        <input
                            type="date"
                            value={endDate}
                            onChange={(e) => handleEndDateChange(e.target.value)}
                            className="border border-gray-300 rounded-md px-3 py-2 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>
                    <button
                        onClick={handleLastMonthClick}
                        className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-3 py-2 rounded-md text-sm transition-colors whitespace-nowrap"
                    >
                        Last 1 Month
                    </button>
                </div>

                <select
                    value={filterParams.limit || 10}
                    onChange={(e) => handleFilterChange('limit', parseInt(e.target.value))}
                    className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                >
                    {[10, 25, 50, 100].map((num) => (
                        <option key={num} value={num}>{num} / page</option>
                    ))}
                </select>
            </div>

            {/* Table */}
            <div className="bg-white shadow-md rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-blue-200 uppercase text-xs font-semibold">
                            <tr>
                                <th className="px-4 py-3 text-left">S.No</th>
                                <th className="px-4 py-3 text-left">Category</th>
                                <th className="px-4 py-3 text-left">Date</th>
                                <th className="px-4 py-3 text-left">Assets Name</th>
                                <th className="px-4 py-3 text-left">Supplier Name</th>
                                <th className="px-4 py-3 text-left">Qty</th>
                                <th className="px-4 py-3 text-left">UOM</th>
                                <th className="px-4 py-3 text-left">Unit Price</th>
                                <th className="px-4 py-3 text-left">Purchase Value</th>
                                <th className="px-4 py-3 text-left">GST</th>
                                <th className="px-4 py-3 text-left">Total Value</th>
                                <th className="px-4 py-3 text-left">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {loading ? (
                                <tr>
                                    <td colSpan={12} className="px-6 py-4 text-center">
                                        <LoaderSpinner />
                                    </td>
                                </tr>
                            ) : assets.length === 0 ? (
                                <tr>
                                    <td colSpan={12} className="px-6 py-4 text-center text-gray-500">
                                        No assets found
                                    </td>
                                </tr>
                            ) : (
                                assets.map((asset, index) => (
                                    <tr key={asset._id} className="hover:bg-gray-50">
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                                            {from + index}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-indigo-600 font-medium capitalize">
                                            {asset.category}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                                            {formatDate(asset.date, systemSettings?.dateFormat?.format || 'd-m-Y')}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm capitalize">{asset.name}</td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">{asset?.supplierName || '---'}</td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">{asset?.quantity}</td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900 capitalize">{asset?.uom?.unit_name
}</td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">₹{asset?.unitPrice?.toFixed(2)}</td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">₹{asset?.purchaseValue?.toFixed(2)}</td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">₹{asset?.gstAmount?.toFixed(2)}</td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">₹{asset?.total?.toFixed(2)}</td>
                                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium">
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => handleView(asset)}
                                                    className="text-blue-600 hover:text-blue-900"
                                                    title="View Details"
                                                >
                                                    <Eye size={18} />
                                                </button>
                                                {hasPermission(permissions, 'assets', 'edit') && (
                                                    <button
                                                        onClick={() => handleEdit(asset._id!)}
                                                        className="text-indigo-600 hover:text-indigo-900"
                                                        title="Edit"
                                                    >
                                                        <Edit size={18} />
                                                    </button>
                                                )}
                                                {hasPermission(permissions, 'assets', 'delete') && (
                                                    <button
                                                        onClick={() => handleDeleteClick(asset._id!)}
                                                        disabled={deletingId === asset._id}
                                                        className="text-red-600 hover:text-red-900 disabled:opacity-50"
                                                        title="Delete"
                                                    >
                                                        <Trash2 size={18} />
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Pagination */}
            {!loading && assets.length > 0 && (
                <PaginationWrapper
                    count={pagination.totalPages}
                    page={filterParams.page || 1}
                    from={from}
                    to={to}
                    total={pagination.total}
                    onChange={(_, newPage) => handleFilterChange('page', newPage)}
                    paginationVariant="outlined"
                    paginationShape="rounded"
                />
            )}

            {/* Delete Confirmation Modal */}
            <DeleteConfirmationModal
                isOpen={showDeleteModal}
                onClose={() => {
                    setShowDeleteModal(false);
                    setSelectedAssetId(null);
                }}
                onConfirm={confirmDelete}
                isDeleting={deletingId !== null}
                title="Confirm Deletion"
                message="Are you sure you want to delete this asset? This action cannot be undone."
            />

            {/* View Details Modal */}
            {showViewModal && selectedAsset && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
                        {/* Modal Header */}
                        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center">
                            <h2 className="text-2xl font-bold text-gray-800">Asset Details</h2>
                            <button
                                onClick={() => {
                                    setShowViewModal(false);
                                    setSelectedAsset(null);
                                }}
                                className="text-gray-500 hover:text-gray-700 p-2 rounded-full hover:bg-gray-100 transition-colors"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Left Column */}
                                <div className="space-y-4">
                                    <div>
                                        <h3 className="text-sm font-medium text-gray-500">Asset Name</h3>
                                        <p className="mt-1 text-lg font-semibold text-gray-900 capitalize">
                                            {selectedAsset.name}
                                        </p>
                                    </div>

                                    <div>
                                        <h3 className="text-sm font-medium text-gray-500">Category</h3>
                                        <p className="mt-1 text-lg text-gray-900 capitalize">
                                            {selectedAsset.category}
                                        </p>
                                    </div>

                                    <div>
                                        <h3 className="text-sm font-medium text-gray-500">Supplier</h3>
                                        <p className="mt-1 text-lg text-gray-900">
                                            {selectedAsset.supplierName || 'N/A'}
                                        </p>
                                    </div>

                                    <div>
                                        <h3 className="text-sm font-medium text-gray-500">Date</h3>
                                        <p className="mt-1 text-lg text-gray-900">
                                            {formatDate(selectedAsset.date, systemSettings?.dateFormat?.format || 'd-m-Y')}
                                        </p>
                                    </div>

                                    <div>
                                        <h3 className="text-sm font-medium text-gray-500">Description</h3>
                                        <div className="mt-1 p-3 bg-gray-50 rounded-lg">
                                            <p className="text-gray-900 whitespace-pre-wrap">
                                                {selectedAsset.description || 'No description provided'}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {/* Right Column */}
                                <div className="space-y-4">
                                    <div>
                                        <h3 className="text-sm font-medium text-gray-500">Quantity</h3>
                                        <p className="mt-1 text-lg text-gray-900 capitalize">
                                            {selectedAsset.quantity} {selectedAsset.uom.unit_name}
                                        </p>
                                    </div>

                                    <div>
                                        <h3 className="text-sm font-medium text-gray-500">Unit Price</h3>
                                        <p className="mt-1 text-lg text-gray-900">
                                            ₹{selectedAsset.unitPrice?.toFixed(2)}
                                        </p>
                                    </div>

                                    <div>
                                        <h3 className="text-sm font-medium text-gray-500">Purchase Value</h3>
                                        <p className="mt-1 text-lg text-gray-900">
                                            ₹{selectedAsset.purchaseValue?.toFixed(2)}
                                        </p>
                                    </div>

                                    <div>
                                        <h3 className="text-sm font-medium text-gray-500">GST Amount</h3>
                                        <p className="mt-1 text-lg text-gray-900">
                                            ₹{selectedAsset.gstAmount?.toFixed(2)}
                                        </p>
                                    </div>

                                    <div>
                                        <h3 className="text-sm font-medium text-gray-500">Total Value</h3>
                                        <p className="mt-1 text-lg font-bold text-green-600">
                                            ₹{selectedAsset.total?.toFixed(2)}
                                        </p>
                                    </div>

                                    {selectedAsset.gst && (
                                        <div>
                                            <h3 className="text-sm font-medium text-gray-500">GST Percentage</h3>
                                            <p className="mt-1 text-lg text-gray-900">
                                                {selectedAsset.gst}%
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="sticky bottom-0 bg-white border-t border-gray-200 px-6 py-4 flex justify-end gap-3">
                            <button
                                onClick={() => {
                                    setShowViewModal(false);
                                    setSelectedAsset(null);
                                }}
                                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
                            >
                                Close
                            </button>
                            {hasPermission(permissions, 'assets', 'edit') && (
                                <button
                                    onClick={() => {
                                        setShowViewModal(false);
                                        handleEdit(selectedAsset._id!);
                                    }}
                                    className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors"
                                >
                                    Edit Asset
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Download Confirmation Modal */}
            {showDownloadConfirm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center">
                    <div
                        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                        onClick={() => setShowDownloadConfirm(false)}
                    />
                    <div className="relative bg-white rounded-lg shadow-xl w-full max-w-md p-6 z-10">
                        <h2 className="text-lg font-semibold text-gray-900 mb-4">
                            Download Report
                        </h2>

                        <p className="text-sm text-gray-600 mb-4">
                            Are you sure you want to download the assets report for the selected date range?
                        </p>

                        <div className="flex justify-center items-center gap-6 text-sm text-gray-800 mb-6">
                            <p>
                                <span className="font-medium">From:</span>{" "}
                                {formatDate(startDate, systemSettings?.dateFormat?.format || 'd-m-Y')}
                            </p>
                            <p>
                                <span className="font-medium">To:</span>{" "}
                                {formatDate(endDate, systemSettings?.dateFormat?.format || 'd-m-Y')}
                            </p>
                        </div>

                        <div className="flex justify-end gap-3">
                            <button
                                onClick={() => setShowDownloadConfirm(false)}
                                className="px-4 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-md transition-colors"
                                disabled={isDownloading}
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleDownloadReport}
                                disabled={isDownloading}
                                className="px-4 py-2 text-sm bg-purple-600 text-white hover:bg-purple-700 rounded-md flex items-center gap-2 transition-colors disabled:opacity-50"
                            >
                                <DownloadIcon size={16} />
                                {isDownloading ? 'Downloading...' : 'Confirm'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}