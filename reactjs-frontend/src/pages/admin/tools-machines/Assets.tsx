import {useEffect, useState} from "react";
import {useSearchParams} from "react-router-dom";
import type {FC, FormEvent} from "react";
import axios, {AxiosError} from "axios";
import {useSelector} from "react-redux";
import {toast} from "react-toastify";
import {Trash2Icon, CirclePlusIcon, PencilIcon, Store, TriangleAlert} from "lucide-react";

import Constants from "../../../constants/api";
import Table from "../../../components/admin/Table";
import TableRow from "@components/admin/TableRow";
import PaginationWrapper from "../../../components/admin/PaginationWrapper";
import Modal from "../../../components/admin/Modal";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import LoaderSpinner from "@components/admin/LoaderSpinner";
// import ProfileCard from "@components/admin/ProfileImage";
import SubmitButton from "@components/admin/SubmitButton";

import type {RootState} from "../../../store";
import type {PermissionAction} from "@models/permissions";
import {hasPermission} from "@utils/hasPermission";
import StatusBadge from "@components/admin/StatusBadge";

/* =======================
   TYPES & INTERFACES
======================= */

interface Asset {
    _id: string;
    name: string;
    qty: number;
    pendingQty?: number;
    image?: string;
    toolType?: string;
    spec?: string;
    reason?: string;
    status?: string;
    purchaseDate?: string;
    warrantyDate?: string;
    placed?: string;
    maxQty?: number;
    minQty?: number;
}

interface AssetRequestFormState {
    type: "instruments" | "assets" | "tools" | "machines";
    name: string;
    qty: number | "";
    pendingQty?: number | "";
    description: string;
    reason: string;
    image?: File | null;
    imagePreview?: string;
}

interface EditAssetFormState {
    name: string;
    toolType: string;
    spec: string;
    qty: number | "";
    pendingQty?: number | "";
    maxQty: number | "";
    minQty: number | "";
    purchaseDate: string;
    warrantyDate: string;
    placed: string;
    reason: string;
    status: string;
}

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

type FormErrors = {
    [key: string]: string;
};

const ASSET_TYPES = ["instruments", "assets", "tools", "machines"] as const;

const toDateInput = (date?: string) => {
    if (!date) return "";
    return new Date(date).toISOString().split("T")[0];
};

/* =======================
   COMPONENT
======================= */

const Assets: FC = () => {
    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector(
        (state: RootState) => state.systemSettings
    );

    const permissions = systemSettings?.permissions || [];

    const [searchParams, setSearchParams] = useSearchParams();

    const [assets, setAssets] = useState<Asset[]>([]);
    const [pagination, setPagination] = useState<PaginationData>({
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1,
    });

    const [isLoading, setIsLoading] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    const [isDeleteModalOpen, setDeleteModalOpen] = useState(false);
    const [itemToDelete, setItemToDelete] = useState<Asset | null>(null);
    const [restockPopup, setStockPopup] = useState(false);
    const [reStockSelectedItem, setRestockSelectedItem] = useState<Asset | null>(null);

    // Request Asset modal state
    const [showRequestModal, setShowRequestModal] = useState(false);
    const [isRequestSubmitting, setIsRequestSubmitting] = useState(false);
    const [assetRequest, setAssetRequest] = useState<AssetRequestFormState>({
        type: "assets",
        name: "",
        qty: "",
        pendingQty: "",
        description: "",
        reason: "",
        image: null,
        imagePreview: undefined,
    });

    // Edit Asset modal state
    const [showEditModal, setShowEditModal] = useState(false);
    const [isEditSubmitting, setIsEditSubmitting] = useState(false);
    const [itemToEdit, setItemToEdit] = useState<Asset | null>(null);
    const [editForm, setEditForm] = useState<EditAssetFormState>({
        name: "",
        toolType: "assets",
        spec: "",
        qty: "",
        pendingQty: "",
        maxQty: "",
        minQty: "",
        purchaseDate: "",
        warrantyDate: "",
        placed: "",
        reason: "",
        status: "",
    });

    const [reStockData, setReStockData] = useState({
        _id: "",
        qty: 0,
        reason: "",
        toolType: "assets",
    });

    const search = searchParams.get("search") || "";
    const limit = Number(searchParams.get("limit") || 10);
    const page = Number(searchParams.get("page") || 1);

    /* =======================
       FETCH ASSETS
    ======================= */

    const fetchAssets = async () => {
        try {
            setIsLoading(true);
            const res = await axios.get(Constants.GET_ALL_ASSETS, {
                params: {search, limit, page},
                headers: {Authorization: `Bearer ${token}`},
            });

            setAssets(res.data.data.assets || []);
            setPagination(res.data.data.pagination);
        } catch {
            toast.error("Failed to fetch assets");
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchAssets();
    }, [search, limit, page]);

    /* =======================
       HANDLERS
    ======================= */

    const handleSearch = (value: string) => {
        setSearchParams({search: value, limit: String(limit), page: "1"});
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({search, limit: String(limit), page: String(newPage)});
    };

    const handleLimitChange = (newLimit: number) => {
        setSearchParams({search, limit: String(newLimit), page: "1"});
    };

    const handleDeleteClick = (item: Asset) => {
        setItemToDelete(item);
        setDeleteModalOpen(true);
    };

    const openRequestModal = () => {
        setAssetRequest({
            type: "assets",
            name: "",
            qty: "",
            pendingQty: "",
            description: "",
            reason: "",
            image: null,
            imagePreview: undefined,
        });
        setShowRequestModal(true);
    };

    const handleEditClick = (item: Asset) => {
        setItemToEdit(item);
        setEditForm({
            name: item.name || "",
            toolType: item.toolType || "assets",
            spec: item.spec || "",
            qty: item.qty ?? "",
            pendingQty: item.pendingQty ?? "",
            maxQty: item.maxQty ?? "",
            minQty: item.minQty ?? "",
            purchaseDate: toDateInput(item.purchaseDate),
            warrantyDate: toDateInput(item.warrantyDate),
            placed: item.placed || "",
            reason: item.reason || "",
            status: item.status || "",
        });
        setShowEditModal(true);
    };

    const handleEditChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
    ) => {
        const {name, value} = e.target;
        setEditForm((prev) => ({
            ...prev,
            [name]:
                name === "qty" || name === "maxQty" || name === "minQty"
                    ? value === "" ? "" : Number(value)
                    : value,
        }));
    };


    const handleSubitRestock = async () => {
        if (!reStockSelectedItem) return;
        try {
            await axios.post(Constants.RESTOCK_TOOL_MACHINE, reStockData, {headers: {Authorization: `Bearer ${token}`}});

            toast.success("Assets restocked successfully");
            setStockPopup(false);
            fetchAssets();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Failed to restock Assets");
        }
    };

    const handleChangeRestockData = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const {name, value} = e.target;
        setReStockData((prev) => ({
            ...prev,
            _id: reStockSelectedItem?._id || "",
            [name]: name === "qty" ? (value === "" ? 0 : Number(value)) : value
        }))
    };


    /* =======================
       SUBMIT ASSET REQUEST
    ======================= */

    const handleRequestSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        try {
            setIsRequestSubmitting(true);
            await axios.post(Constants.MAKE_REQUEST_ASSETS, assetRequest, {
                headers: {Authorization: `Bearer ${token}`},
            });

            toast.success("Asset request submitted successfully");
            setShowRequestModal(false);
            fetchAssets();
        } catch (error) {
            const err = error as AxiosError<{errors?: FormErrors; message?: string}>;
            if (err.response?.data?.errors) {
                const firstError = Object.values(err.response.data.errors)[0];
                toast.error(firstError || "Failed to submit request");
            } else {
                toast.error(err.response?.data?.message || "Failed to submit request");
            }
        } finally {
            setIsRequestSubmitting(false);
        }
    };

    /* =======================
       SUBMIT EDIT
    ======================= */

    const handleEditSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!itemToEdit) return;

        try {
            setIsEditSubmitting(true);
            await axios.put(
                `${Constants.UPDATE_REQUEST_ASSETS}/${itemToEdit._id}`,
                editForm,
                {headers: {Authorization: `Bearer ${token}`}}
            );

            toast.success("Asset updated successfully");
            setShowEditModal(false);
            fetchAssets();
        } catch (error) {
            const err = error as AxiosError<{errors?: FormErrors; message?: string}>;
            if (err.response?.data?.errors) {
                const firstError = Object.values(err.response.data.errors)[0];
                toast.error(firstError || "Failed to update asset");
            } else {
                toast.error(err.response?.data?.message || "Failed to update asset");
            }
        } finally {
            setIsEditSubmitting(false);
        }
    };

    /* =======================
       DELETE CONFIRM
    ======================= */

    const confirmDelete = async () => {
        if (!itemToDelete) return;

        try {
            setIsDeleting(true);
            await axios.delete(
                `${Constants.DELETE_ASSETS}/${itemToDelete._id}`,
                {headers: {Authorization: `Bearer ${token}`}}
            );

            toast.success("Asset deleted");
            fetchAssets();
            setDeleteModalOpen(false);
        } catch {
            toast.error("Delete failed");
        } finally {
            setIsDeleting(false);
        }
    };

    /* =======================
       TABLE CONFIG
    ======================= */
    const handleRestockClick = (item: Asset) => {
        setRestockSelectedItem(item);
        setStockPopup(true);
    }

    const tableHeader = ["#", "Asset", "Type", "Qty", "Status", "Actions"];

    const tableActions = [
        {
            label: "Edit",
            slug: "edit",
            icon: <PencilIcon size={14} />,
            onClick: (item: Asset) => handleEditClick(item),
        },
        {
            label: "Restock",
            slug: "edit",
            icon: <Store size={14} />,
            onClick: (item: Asset) => handleRestockClick(item),
        },
        {
            label: "Delete",
            slug: "delete",
            icon: <Trash2Icon size={14} />,
            onClick: (item: Asset) => handleDeleteClick(item),
        },
    ];

    const allowedActions = tableActions.filter((action) =>
        hasPermission(
            permissions,
            "assets",
            action.slug.toLowerCase() as PermissionAction
        )
    );

    /* =======================
       PAGINATION RANGE
    ======================= */

    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    /* =======================
       JSX
    ======================= */

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold">Assets</h1>

                {hasPermission(permissions, "assets", "create") && (
                    <button
                        onClick={openRequestModal}
                        className="bg-green-600 text-white px-3 py-2 rounded-md flex items-center gap-2"
                    >
                        <CirclePlusIcon size={14} />
                        Request Asset
                    </button>
                )}
            </div>

            <div className="flex justify-between gap-4">
                <input
                    type="text"
                    placeholder="Search assets..."
                    value={search}
                    onChange={(e) => handleSearch(e.target.value)}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />

                <select
                    value={limit}
                    onChange={(e) => handleLimitChange(Number(e.target.value))}
                    className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                >
                    {[10, 25, 50].map((n) => (
                        <option key={n} value={n}>
                            {n} / page
                        </option>
                    ))}
                </select>
            </div>

            <Table headers={tableHeader}>
                {!isLoading &&
                    assets.map((item, index) => (
                        <TableRow
                            key={item._id}
                            row={item}
                            index={index + from}
                            columns={[
                                // <ProfileCard
                                //     imageUrl={item.image}
                                //     name={item.name}
                                //     primary
                                // />,
                                item.name,
                                item.toolType
                                    ? item.toolType.charAt(0).toUpperCase() + item.toolType.slice(1)
                                    : "—",
                                <div className="flex items-center gap-2">
                                    <span className={item.qty <= (item.minQty || 0) ? 'text-red-600 font-bold' : ''}>
                                        {item.qty}
                                    </span>
                                    {item.qty <= (item.minQty || 0) && (
                                        <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-1 text-xs font-medium text-red-600 leading-none">
                                            <TriangleAlert size={12} className="shrink-0" />
                                            <span>Low Stock</span>
                                        </span>
                                    )}
                                </div>,
                                <StatusBadge status={item?.status || 0} />,
                            ]}
                            actions={allowedActions}
                        />
                    ))}

                {!isLoading && assets.length === 0 && (
                    <tr>
                        <td colSpan={tableHeader.length} className="text-center py-4">
                            No assets found
                        </td>
                    </tr>
                )}

                {isLoading && (
                    <tr>
                        <td colSpan={tableHeader.length} className="text-center py-4">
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
                onChange={(_, p) => handlePageChange(p)}
            />

            {/* REQUEST ASSET MODAL */}
            <Modal
                isOpen={showRequestModal}
                onClose={() => setShowRequestModal(false)}
                title="Request Asset"
            >
                <form onSubmit={handleRequestSubmit} className="space-y-4">
                    {/* Type Dropdown */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Type <em className="text-red-500">*</em>
                        </label>
                        <select
                            value={assetRequest.type}
                            onChange={(e) =>
                                setAssetRequest({
                                    ...assetRequest,
                                    type: e.target.value as AssetRequestFormState["type"],
                                })
                            }
                            className="w-full border border-gray-300 px-4 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        >
                            {ASSET_TYPES.map((t) => (
                                <option key={t} value={t}>
                                    {t.charAt(0).toUpperCase() + t.slice(1)}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Name */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Name of the Asset <em className="text-red-500">*</em>
                        </label>
                        <input
                            type="text"
                            placeholder="Enter asset name"
                            value={assetRequest.name}
                            onChange={(e) =>
                                setAssetRequest({...assetRequest, name: e.target.value})
                            }
                            className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>

                    {/* Quantity */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Quantity <em className="text-red-500">*</em>
                        </label>
                        <input
                            type="number"
                            placeholder="Enter quantity"
                            min={1}
                            onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                e.currentTarget.blur();
                            }}
                            value={assetRequest.pendingQty}
                            onChange={(e) =>
                                setAssetRequest({
                                    ...assetRequest,
                                    pendingQty: e.target.value === "" ? "" : Number(e.target.value),
                                })
                            }
                            className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>

                    {/* Description */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Description / Specification
                        </label>
                        <textarea
                            placeholder="Enter description or specification"
                            value={assetRequest.description}
                            rows={3}
                            onChange={(e) =>
                                setAssetRequest({...assetRequest, description: e.target.value})
                            }
                            className="w-full border border-gray-300 px-4 py-2 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>

                    {/* Reason */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Reason <em className="text-red-500">*</em>
                        </label>
                        <textarea
                            placeholder="Why do you need this asset?"
                            value={assetRequest.reason}
                            rows={3}
                            onChange={(e) =>
                                setAssetRequest({...assetRequest, reason: e.target.value})
                            }
                            className="w-full border border-gray-300 px-4 py-2 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>

                    <SubmitButton
                        isDisabled={isRequestSubmitting}
                        isLoading={isRequestSubmitting}
                        mode="create"
                    />
                </form>
            </Modal>

            {/* EDIT ASSET MODAL */}
            <Modal
                isOpen={showEditModal}
                onClose={() => setShowEditModal(false)}
                title="Edit Asset"
            >
                <form onSubmit={handleEditSubmit} className="space-y-4">

                    {/* Name */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Name <em className="text-red-500">*</em>
                        </label>
                        <input
                            type="text"
                            name="name"
                            placeholder="Enter asset name"
                            value={editForm.name}
                            onChange={handleEditChange}
                            required
                            className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>

                    {/* Type */}
                    {/* <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Type <em className="text-red-500">*</em>
                        </label>
                        <select
                            name="toolType"
                            value={editForm.toolType}
                            onChange={handleEditChange}
                            className="w-full border border-gray-300 px-4 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        >
                            {ASSET_TYPES.map((t) => (
                                <option key={t} value={t}>
                                    {t.charAt(0).toUpperCase() + t.slice(1)}
                                </option>
                            ))}
                        </select>
                    </div> */}

                    {/* Qty / Min / Max */}
                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Qty <em className="text-red-500">*</em>
                            </label>
                            <input
                                type="number"
                                name="qty"
                                onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                    e.currentTarget.blur();
                                }}
                                placeholder="Qty"
                                min={0}
                                value={editForm.qty}
                                onChange={handleEditChange}
                                required
                                className="w-full border border-gray-300 px-3 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>
                        {/* <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Min Qty
                            </label>
                            <input
                                type="number"
                                onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                    e.currentTarget.blur();
                                }}
                                name="minQty"
                                placeholder="Min"
                                readOnly
                                min={0}
                                value={editForm.minQty}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-3 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div> */}
                        {/* <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Max Qty
                            </label>
                            <input
                                type="number"
                                onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                    e.currentTarget.blur();
                                }}
                                name="maxQty"
                                readOnly
                                placeholder="Max"
                                min={0}
                                value={editForm.maxQty}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-3 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div> */}
                    </div>

                    {/* Purchase Date / Warranty Date */}
                    {/* <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Purchase Date
                            </label>
                            <input
                                type="date"
                                readOnly
                                name="purchaseDate"
                                value={editForm.purchaseDate}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-3 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Warranty Date
                            </label>
                            <input
                                type="date"
                                readOnly
                                name="warrantyDate"
                                value={editForm.warrantyDate}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-3 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>
                    </div> */}

                    {/* Placed */}
                    {/* <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Placed / Location
                        </label>
                        <input
                            type="text"
                            name="placed"
                            placeholder="Where is this asset stored?"
                            value={editForm.placed}
                            onChange={handleEditChange}
                            className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div> */}

                    {/* Status */}
                    {/* <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Status
                        </label>
                        <select
                            name="status"
                            value={editForm.status}
                            onChange={handleEditChange}
                            className="w-full border border-gray-300 px-4 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        >
                            <option value="">— Select status —</option>
                            {STATUS_OPTIONS.map((s) => (
                                <option key={s} value={s}>
                                    {s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, " ")}
                                </option>
                            ))}
                        </select>
                    </div> */}

                    {/* Spec */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Specification
                        </label>
                        <textarea
                            name="spec"
                            placeholder="Enter specification details"
                            value={editForm.spec}
                            rows={3}
                            onChange={handleEditChange}
                            className="w-full border border-gray-300 px-4 py-2 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>

                    {/* Reason */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Reason
                        </label>
                        <textarea
                            name="reason"
                            placeholder="Reason for this asset"
                            value={editForm.reason}
                            rows={2}
                            onChange={handleEditChange}
                            className="w-full border border-gray-300 px-4 py-2 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>

                    <SubmitButton
                        isDisabled={isEditSubmitting}
                        isLoading={isEditSubmitting}
                        mode="edit"
                    />
                </form>
            </Modal>

            {restockPopup && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50">

                    <div className="relative bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl">

                        {/*  Close Button */}
                        <button
                            onClick={() => setStockPopup(false)}
                            className="absolute top-3 right-3 text-gray-500 hover:text-red-500 text-xl font-bold"
                        >
                            ✕
                        </button>

                        {/* Header */}
                        <h2 className="text-2xl font-semibold text-gray-800 mb-4">
                            Restock : {reStockSelectedItem?.name}
                        </h2>

                        {/* Quantity */}
                        <div className="mb-4">
                            <label htmlFor="reStockQty" className="block text-sm text-gray-600 mb-1">
                                Restock Quantity
                            </label>
                            <input
                                type="number"
                                onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                    e.currentTarget.blur();
                                }}
                                id="reStockQty"
                                name="reStockQty"
                                placeholder="Enter quantity"
                                onChange={handleChangeRestockData}
                                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>

                        {/* Reason */}
                        <div className="mb-6">
                            <label htmlFor="reStockReason" className="block text-sm text-gray-600 mb-1">
                                Reason for Restock
                            </label>
                            <textarea
                                id="reStockReason"
                                name="reStockReason"
                                placeholder="Enter reason"
                                onChange={handleChangeRestockData}
                                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>

                        {/* Buttons */}
                        <div className="flex justify-end gap-3">
                            <button
                                onClick={() => setStockPopup(false)}
                                className="px-4 py-2 rounded-lg border text-gray-600 hover:bg-gray-100"
                            >
                                Cancel
                            </button>

                            <button
                                className="px-4 py-2 rounded-lg bg-blue-500 text-white hover:bg-blue-600"
                                onClick={handleSubitRestock}
                            >
                                Restock
                            </button>
                        </div>

                    </div>
                </div>
            )}

            <DeleteConfirmationModal
                isOpen={isDeleteModalOpen}
                onClose={() => setDeleteModalOpen(false)}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
                title="Delete Asset"
                message="Are you sure you want to delete this asset?"
            />
        </div>
    );
};

export default Assets;