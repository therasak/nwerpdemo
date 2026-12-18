import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { FC, FormEvent } from "react";
import axios, { AxiosError } from "axios";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Trash2Icon, CirclePlusIcon, Edit, Store, TriangleAlert } from "lucide-react";

import Constants from "../../../constants/api";
import Table from "../../../components/admin/Table";
import TableRow from "@components/admin/TableRow";
import PaginationWrapper from "../../../components/admin/PaginationWrapper";
import Modal from "../../../components/admin/Modal";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import LoaderSpinner from "@components/admin/LoaderSpinner";
// import ProfileCard from "@components/admin/ProfileImage";
import SubmitButton from "@components/admin/SubmitButton";

import type { RootState } from "../../../store";
import type { PermissionAction } from "@models/permissions";
import { hasPermission } from "@utils/hasPermission";
import StatusBadge from "@components/admin/StatusBadge";

//TYPES & INTERFACES

interface Instrument {
    _id: string;
    name: string;
    qty: number;
    pendingQty?: number;
    image?: string;
    toolType?: string;
    minQty?: number;
    maxQty?: number;
    spec?: string;
    reason?: string;
    status?: string;
    placed?: string;
    purchaseDate?: string;
    warrantyDate?: string;
    documentAttach?: string;

    instrumentNumber?: string;
    instrumentRange?: string;
    make?: string;
    slNoInstrument?: string;
    leastCount?: string;
    frequency?: string;
    errorAcceptance?: string;
    refStandard?: string;
    calibratedDate?: string;
    calibratedDueDate?: string;
}
interface InstrumentRequestFormState {
    type: "instruments" | "assets" | "tools" | "machines";
    name: string;
    qty: number | "";
    pendingQty?: number | "";
    description: string;
    reason: string;
    image?: File | null;
    imagePreview?: string;

    instrumentNumber?: string;
    instrumentRange?: string;
    make?: string;
    slNoInstrument?: string;
    leastCount?: string;
    frequency?: string;
    errorAcceptance?: string;
    refStandard?: string;
    calibratedDate?: string;
    calibratedDueDate?: string;
}
interface EditFormState {
    name: string;
    toolType: string;
    qty: number | "";
    pendingQty?: number | "";
    spec: string;
    reason: string;
    placed: string;
    purchaseDate: string;
    warrantyDate: string;
    status: string;
    image: File | null;
    imagePreview: string;
    documentAttach: File | null;
    documentName: string;
    existingDocument: string;

    instrumentNumber: string;
    instrumentRange: string;
    make: string;
    slNoInstrument: string;
    leastCount: string;
    frequency: string;
    errorAcceptance: string;
    refStandard: string;
    calibratedDate: string;
    calibratedDueDate: string;
}
interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}
type FormErrors = { [key: string]: string };

// Format ISO date string → YYYY-MM-DD for <input type="date">
const toDateInput = (iso?: string): string => {
    if (!iso) return "";
    return iso.split("T")[0];
};

//  COMPONENT

const InstrumentList: FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const [searchParams, setSearchParams] = useSearchParams();
    const [instruments, setInstruments] = useState<Instrument[]>([]);
    const [pagination, setPagination] = useState<PaginationData>({ total: 0, page: 1, limit: 10, totalPages: 1 });
    const [isLoading, setIsLoading] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isDeleteModalOpen, setDeleteModalOpen] = useState(false);
    const [itemToDelete, setItemToDelete] = useState<Instrument | null>(null);
    const [showRequestModal, setShowRequestModal] = useState(false);
    const [isRequestSubmitting, setIsRequestSubmitting] = useState(false);

    const [instrumentRequest, setInstrumentRequest] = useState<InstrumentRequestFormState>({
        type: "instruments",
        name: "",
        qty: "",
        pendingQty: "",
        description: "",
        reason: "",
        image: null,
        imagePreview: undefined,

        instrumentNumber: "",
        instrumentRange: "",
        make: "",
        slNoInstrument: "",
        leastCount: "",
        frequency: "",
        errorAcceptance: "",
        refStandard: "",
        calibratedDate: "",
        calibratedDueDate: "",
    });

    const [showEditModal, setShowEditModal] = useState(false);
    const [isEditSubmitting, setIsEditSubmitting] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editForm, setEditForm] = useState<EditFormState>({
        name: "",
        toolType: "",
        qty: "",
        pendingQty: "",
        spec: "",
        reason: "",
        placed: "",
        purchaseDate: "",
        warrantyDate: "",
        status: "",
        image: null,
        imagePreview: "",
        documentAttach: null,
        documentName: "",
        existingDocument: "",

        instrumentNumber: "",
        instrumentRange: "",
        make: "",
        slNoInstrument: "",
        leastCount: "",
        frequency: "",
        errorAcceptance: "",
        refStandard: "",
        calibratedDate: "",
        calibratedDueDate: "",
    });

    const search = searchParams.get("search") || "";
    const limit = Number(searchParams.get("limit") || 10);
    const page = Number(searchParams.get("page") || 1);

    // FETCH

    const fetchInstruments = async () => {
        try {
            setIsLoading(true);
            const res = await axios.get(Constants.GET_ALL_INSTRUMENTS, {
                params: { search, limit, page },
                headers: { Authorization: `Bearer ${token}` },
            });
            setInstruments(res.data.data.instruments || []);
            setPagination(res.data.data.pagination);
        } catch {
            toast.error("Failed to fetch instruments");
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => { fetchInstruments(); }, [search, limit, page]);

    //    SEARCH / PAGE / LIMIT
    const handleSearch = (v: string) => setSearchParams({ search: v, limit: String(limit), page: "1" });
    const handlePageChange = (p: number) => setSearchParams({ search, limit: String(limit), page: String(p) });
    const handleLimitChange = (l: number) => setSearchParams({ search, limit: String(l), page: "1" });

    const [restockPopup, setStockPopup] = useState(false);
    const [reStockSelectedItem, setRestockSelectedItem] = useState<Instrument | null>(null);

    //  REQUEST MODAL
    const openRequestModal = () => {
        setInstrumentRequest({
            type: "instruments", name: "", qty: "", description: "",
            reason: "", image: null, imagePreview: undefined,
        });
        setShowRequestModal(true);
    };

    const [reStockData, setReStockData] = useState({
        _id: "",
        qty: 0,
        reason: "",
        toolType: "instruments",
    });

    // const handleRequestImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    //     const file = e.target.files?.[0];
    //     if (!file) return;
    //     if (file.size > 5 * 1024 * 1024) {toast.error("Image must be under 5MB"); return;}
    //     setInstrumentRequest((prev) => ({...prev, image: file, imagePreview: URL.createObjectURL(file)}));
    // };

    const handleRequestSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!instrumentRequest.name.trim()) { toast.error("Instrument name is required"); return; }
        if (!instrumentRequest.pendingQty || Number(instrumentRequest.pendingQty) <= 0) { toast.error("Valid quantity required"); return; }

        const formData = new FormData();
        formData.append("type", instrumentRequest.type);
        formData.append("name", instrumentRequest.name.trim());
        formData.append("pendingQty", String(instrumentRequest.pendingQty));
        formData.append("qty", String(instrumentRequest.qty));
        formData.append("spec", instrumentRequest.description.trim());
        formData.append("reason", instrumentRequest.reason.trim());
        formData.append("status", "pending");
        if (instrumentRequest.image) formData.append("image", instrumentRequest.image);

        if (instrumentRequest.instrumentNumber) formData.append("instrumentNumber", instrumentRequest.instrumentNumber);
        if (instrumentRequest.instrumentRange) formData.append("instrumentRange", instrumentRequest.instrumentRange);
        if (instrumentRequest.make) formData.append("make", instrumentRequest.make);
        if (instrumentRequest.slNoInstrument) formData.append("slNoInstrument", instrumentRequest.slNoInstrument);
        if (instrumentRequest.leastCount) formData.append("leastCount", instrumentRequest.leastCount);
        if (instrumentRequest.frequency) formData.append("frequency", instrumentRequest.frequency);
        if (instrumentRequest.errorAcceptance) formData.append("errorAcceptance", instrumentRequest.errorAcceptance);
        if (instrumentRequest.refStandard) formData.append("refStandard", instrumentRequest.refStandard);
        if (instrumentRequest.calibratedDate) formData.append("calibratedDate", instrumentRequest.calibratedDate);
        if (instrumentRequest.calibratedDueDate) formData.append("calibratedDueDate", instrumentRequest.calibratedDueDate);

        try {
            setIsRequestSubmitting(true);
            await axios.post(Constants.MAKE_REQUEST_INSTRUMENT, formData, {
                headers: { Authorization: `Bearer ${token}`, "Content-Type": "multipart/form-data" },
            });
            toast.success("Instrument request submitted successfully");
            setShowRequestModal(false);
            fetchInstruments();
        } catch (error) {
            const err = error as AxiosError<{ errors?: FormErrors; message?: string }>;
            toast.error(
                err.response?.data?.errors
                    ? Object.values(err.response.data.errors)[0]
                    : err.response?.data?.message || "Failed to submit request"
            );
        } finally {
            setIsRequestSubmitting(false);
        }
    };

    /* =======================
       EDIT MODAL
    ======================= */

    const handleEditClick = (item: Instrument) => {
        setEditingId(item._id);
        setEditForm({
            name: item.name || "",
            toolType: item.toolType || "",
            qty: item.qty ?? "",
            pendingQty: item.pendingQty ?? "",
            spec: item.spec || "",
            reason: item.reason || "",
            placed: item.placed || "",
            purchaseDate: toDateInput(item.purchaseDate),
            warrantyDate: toDateInput(item.warrantyDate),
            status: item.status || "",
            image: null,
            imagePreview: item.image || "",
            documentAttach: null,
            documentName: "",
            existingDocument: item.documentAttach || "",

            instrumentNumber: item.instrumentNumber || "",
            instrumentRange: item.instrumentRange || "",
            make: item.make || "",
            slNoInstrument: item.slNoInstrument || "",
            leastCount: item.leastCount || "",
            frequency: item.frequency || "",
            errorAcceptance: item.errorAcceptance || "",
            refStandard: item.refStandard || "",
            calibratedDate: toDateInput(item.calibratedDate),
            calibratedDueDate: toDateInput(item.calibratedDueDate),
        });
        setShowEditModal(true);
    };

    const setEdit = (key: keyof EditFormState, value: string | number) =>
        setEditForm((prev) => ({ ...prev, [key]: value }));

    // const handleEditImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    //     const file = e.target.files?.[0];
    //     if (!file) return;
    //     if (file.size > 5 * 1024 * 1024) {toast.error("Image must be under 5MB"); return;}
    //     setEditForm((prev) => ({...prev, image: file, imagePreview: URL.createObjectURL(file)}));
    // };


    const handleEditSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!editingId) return;
        if (!editForm.name.trim()) { toast.error("Name is required"); return; }
        if (!editForm.pendingQty || Number(editForm.pendingQty) <= 0) { toast.error("Valid pending quantity is required"); return; }

        const formData = new FormData();
        formData.append("name", editForm.name.trim());
        formData.append("toolType", editForm.toolType.trim());
        formData.append("qty", String(editForm.qty));
        formData.append("pendingQty", String(editForm.pendingQty));
        formData.append("spec", editForm.spec.trim());
        formData.append("reason", editForm.reason.trim());
        formData.append("placed", editForm.placed.trim());
        formData.append("purchaseDate", editForm.purchaseDate);
        formData.append("warrantyDate", editForm.warrantyDate);
        formData.append("status", editForm.status);
        if (editForm.image) formData.append("image", editForm.image);
        if (editForm.documentAttach) formData.append("documentAttach", editForm.documentAttach);

        if (editForm.instrumentNumber) formData.append("instrumentNumber", editForm.instrumentNumber);
        if (editForm.instrumentRange) formData.append("instrumentRange", editForm.instrumentRange);
        if (editForm.make) formData.append("make", editForm.make);
        if (editForm.slNoInstrument) formData.append("slNoInstrument", editForm.slNoInstrument);
        if (editForm.leastCount) formData.append("leastCount", editForm.leastCount);
        if (editForm.frequency) formData.append("frequency", editForm.frequency);
        if (editForm.errorAcceptance) formData.append("errorAcceptance", editForm.errorAcceptance);
        if (editForm.refStandard) formData.append("refStandard", editForm.refStandard);
        if (editForm.calibratedDate) formData.append("calibratedDate", editForm.calibratedDate);
        if (editForm.calibratedDueDate) formData.append("calibratedDueDate", editForm.calibratedDueDate);

        try {
            setIsEditSubmitting(true);
            await axios.put(
                `${Constants.UPDATE_INSTRUMENT_URL}/${editingId}`,
                formData,
                { headers: { Authorization: `Bearer ${token}`, "Content-Type": "multipart/form-data" } }
            );
            toast.success("Instrument updated successfully");
            setShowEditModal(false);
            fetchInstruments();
        } catch (error) {
            const err = error as AxiosError<{ errors?: FormErrors; message?: string }>;
            toast.error(
                err.response?.data?.errors
                    ? Object.values(err.response.data.errors)[0]
                    : err.response?.data?.message || "Failed to update"
            );
        } finally {
            setIsEditSubmitting(false);
        }
    };

    /* =======================
       DELETE
    ======================= */

    const handleDeleteClick = (item: Instrument) => { setItemToDelete(item); setDeleteModalOpen(true); };

    const confirmDelete = async () => {
        if (!itemToDelete) return;
        try {
            setIsDeleting(true);
            await axios.delete(`${Constants.DELETE_INSTRUMENT_URL}/${itemToDelete._id}`,
                { headers: { Authorization: `Bearer ${token}` } });
            toast.success("Instrument deleted");
            fetchInstruments();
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

    const handleRestockClick = (item: Instrument) => {
        setRestockSelectedItem(item);
        setStockPopup(true);
    }

    const handleChangeRestockData = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setReStockData((prev) => ({
            ...prev,
            _id: reStockSelectedItem?._id || "",
            [name]: name === "qty" ? (value === "" ? 0 : Number(value)) : value
        }))
    };

    const tableHeader = [
        "#", 
        "Instrument Number", 
        "Instrument Name", 
        "Instrument Range",
        "Make",
        "Type", 
        "Qty", 
        "Status", 
        "Actions"
    ];

    const tableActions = [
        { 
            label: "Edit", 
            slug: "edit",
            icon: <Edit size={14} />, 
            onClick: (item: Instrument) => handleEditClick(item) 
        },
        {
            label: "Restock",
            slug: "edit",
            icon: <Store size={14} />,
            onClick: (item: Instrument) => handleRestockClick(item),
        },
        { 
            label: "Delete", 
            slug: "delete",
            icon: <Trash2Icon size={14} />, 
            onClick: (item: Instrument) => handleDeleteClick(item) 
        },
    ];

    const allowedActions = tableActions.filter((action) =>
        hasPermission(permissions, "instruments", action.slug.toLowerCase() as PermissionAction)
    );

    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);


    const handleSubitRestock = async () => {
        if (!reStockSelectedItem) return;
        try {
            await axios.post(Constants.RESTOCK_TOOL_MACHINE, reStockData, { headers: { Authorization: `Bearer ${token}` } });

            toast.success("Instruments restocked successfully");
            setStockPopup(false);
            fetchInstruments();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Failed to restock Instruments");
        }
    };


    /* =======================
       JSX
    ======================= */

    return (
        <div className="space-y-4">

            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold">Instruments</h1>
                {hasPermission(permissions, "instruments", "create") && (
                    <button onClick={openRequestModal} className="bg-green-600 text-white px-3 py-2 rounded-md flex items-center gap-2">
                        <CirclePlusIcon size={14} /> Request Instrument
                    </button>
                )}
            </div>

            <div className="flex justify-between gap-4">
                <input
                    type="text"
                    placeholder="Search instrument..."
                    value={search}
                    onChange={(e) => handleSearch(e.target.value)}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600" />
                <select
                    value={limit}
                    onChange={(e) => handleLimitChange(Number(e.target.value))}
                    className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600">
                    {[10, 25, 50].map((n) => <option key={n} value={n}>{n} / page</option>)}
                </select>
            </div>

            <Table headers={tableHeader}>
                {!isLoading && instruments.map((item, index) => (
                    <TableRow key={item._id} row={item} index={index + from}
                        columns={[
                            // <ProfileCard imageUrl={item.image} name={item.name} primary />,
                            item.instrumentNumber || "",
                            item.name,
                            item.instrumentRange || "",
                            item.make || "",
                            item.toolType ? item.toolType.charAt(0).toUpperCase() + item.toolType.slice(1) : "—",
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
                {!isLoading && instruments.length === 0 && (
                    <tr><td colSpan={tableHeader.length} className="text-center py-4">No instruments found</td></tr>
                )}
                {isLoading && (
                    <tr><td colSpan={tableHeader.length} className="text-center py-4"><LoaderSpinner /></td></tr>
                )}
            </Table>

            <PaginationWrapper count={pagination.totalPages} page={page} from={from} to={to}
                total={pagination.total} onChange={(_, p) => handlePageChange(p)} />

            {/* ── REQUEST MODAL ── */}
            <Modal isOpen={showRequestModal} onClose={() => setShowRequestModal(false)} title="Request Instrument">
                <form onSubmit={handleRequestSubmit} className="space-y-4">

                    {/* Type Dropdown */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Type <em className="text-red-500">*</em>
                        </label>
                        <select
                            value={instrumentRequest.type}
                            onChange={(e) =>
                                setInstrumentRequest({
                                    ...instrumentRequest,
                                    type: e.target.value as InstrumentRequestFormState["type"],
                                })
                            }
                            className="w-full border border-gray-300 px-4 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                            disabled
                        >
                            {(["instruments", "assets", "tools", "machines"] as const).map((t) => (
                                <option key={t} value={t}>
                                    {t.charAt(0).toUpperCase() + t.slice(1)}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Name of the Instrument <em className="text-red-500">*</em></label>
                        <input
                            type="text"
                            placeholder="Enter instrument name"
                            value={instrumentRequest.name}
                            onChange={(e) => setInstrumentRequest({ ...instrumentRequest, name: e.target.value })}
                            className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600" />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Pending Quantity <em className="text-red-500">*</em></label>
                        <input
                            type="number"
                            placeholder="Enter quantity"
                            onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                e.currentTarget.blur();
                            }}
                            value={instrumentRequest.pendingQty}
                            onChange={(e) => setInstrumentRequest({ ...instrumentRequest, pendingQty: e.target.value === "" ? "" : Number(e.target.value) })}
                            className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600" />
                    </div>

                    {instrumentRequest.type === "instruments" && (
                        <div className="space-y-4">

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Instrument Identification Number</label>
                                    <input
                                        type="text"
                                        value={instrumentRequest.instrumentNumber}
                                        onChange={(e) => setInstrumentRequest({ ...instrumentRequest, instrumentNumber: e.target.value })}
                                        placeholder="Enter instrument number"
                                        className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Instrument Range</label>
                                    <input
                                        type="text"
                                        value={instrumentRequest.instrumentRange}
                                        onChange={(e) => setInstrumentRequest({ ...instrumentRequest, instrumentRange: e.target.value })}
                                        placeholder="Enter instrument range"
                                        className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Make</label>
                                    <input
                                        type="text"
                                        value={instrumentRequest.make}
                                        onChange={(e) => setInstrumentRequest({ ...instrumentRequest, make: e.target.value })}
                                        placeholder="Enter make"
                                        className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">SL.NO For Instrument</label>
                                    <input
                                        type="text"
                                        value={instrumentRequest.slNoInstrument}
                                        onChange={(e) => setInstrumentRequest({ ...instrumentRequest, slNoInstrument: e.target.value })}
                                        placeholder="Enter serial number"
                                        className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Least Count</label>
                                    <input
                                        type="text"
                                        value={instrumentRequest.leastCount}
                                        onChange={(e) => setInstrumentRequest({ ...instrumentRequest, leastCount: e.target.value })}
                                        placeholder="Enter least count"
                                        className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Frequency</label>
                                    <input
                                        type="text"
                                        value={instrumentRequest.frequency}
                                        onChange={(e) => setInstrumentRequest({ ...instrumentRequest, frequency: e.target.value })}
                                        placeholder="Enter frequency"
                                        className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Error Acceptance Criteria</label>
                                <input
                                    type="text"
                                    value={instrumentRequest.errorAcceptance}
                                    onChange={(e) => setInstrumentRequest({ ...instrumentRequest, errorAcceptance: e.target.value })}
                                    placeholder="Enter error acceptance criteria"
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Reference Standard</label>
                                <input
                                    type="text"
                                    value={instrumentRequest.refStandard}
                                    onChange={(e) => setInstrumentRequest({ ...instrumentRequest, refStandard: e.target.value })}
                                    placeholder="Enter reference standard"
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Calibrated Date</label>
                                    <input
                                        type="date"
                                        value={instrumentRequest.calibratedDate}
                                        onChange={(e) => setInstrumentRequest({ ...instrumentRequest, calibratedDate: e.target.value })}
                                        className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Calibrated Due Date</label>
                                    <input
                                        type="date"
                                        value={instrumentRequest.calibratedDueDate}
                                        onChange={(e) => setInstrumentRequest({ ...instrumentRequest, calibratedDueDate: e.target.value })}
                                        className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Description / Specification</label>
                        <textarea
                            placeholder="Enter description or specification"
                            value={instrumentRequest.description} rows={3}
                            onChange={(e) => setInstrumentRequest({ ...instrumentRequest, description: e.target.value })}
                            className="w-full border border-gray-300 px-4 py-2 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-purple-600" />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Reason <em className="text-red-500">*</em></label>
                        <textarea
                            placeholder="Why do you need this instrument?"
                            value={instrumentRequest.reason} rows={3}
                            onChange={(e) => setInstrumentRequest({ ...instrumentRequest, reason: e.target.value })}
                            className="w-full border border-gray-300 px-4 py-2 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-purple-600" />
                    </div>
                    <SubmitButton
                        isDisabled={isRequestSubmitting}
                        isLoading={isRequestSubmitting}
                        mode="create" />
                </form>
            </Modal>

            {/* ── EDIT MODAL ── */}
            <Modal isOpen={showEditModal} onClose={() => setShowEditModal(false)} title="Edit Instrument">
                <form onSubmit={handleEditSubmit} className="space-y-4">

                    {/* Name */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Name <em className="text-red-500">*</em></label>
                        <input type="text" value={editForm.name} onChange={(e) => setEdit("name", e.target.value)}
                            placeholder="Enter instrument name"
                            className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600" />
                    </div>

                    {/* Tool Type */}
                    {/* <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Tool Type</label>
                        <input
                            type="text" value={editForm.toolType}
                            onChange={(e) => setEdit("toolType", e.target.value)}
                            placeholder="e.g. instrument, measuring..."
                            className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600" />
                    </div> */}

                    {/* Qty */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Pending Quantity <em className="text-red-500">*</em></label>
                        <input
                            type="number"
                            onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                e.currentTarget.blur();
                            }}
                            min={1}
                            value={editForm.pendingQty}
                            onChange={(e) => setEdit("pendingQty", e.target.value === "" ? "" : Number(e.target.value))}
                            placeholder="Enter pending quantity"
                            className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600" />
                    </div>

                    {/* Placed */}
                    {/* <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Placed / Location</label>
                        <input
                            type="text"
                            value={editForm.placed}
                            onChange={(e) => setEdit("placed", e.target.value)}
                            placeholder="e.g. Warehouse A, Room 3"
                            className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600" />
                    </div> */}

                    {/* Dates */}
                    {/* <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Purchase Date</label>
                            <input
                                type="date"
                                value={editForm.purchaseDate}
                                onChange={(e) => setEdit("purchaseDate", e.target.value)}
                                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600" />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Warranty Date</label>
                            <input
                                type="date"
                                value={editForm.warrantyDate}
                                onChange={(e) => setEdit("warrantyDate", e.target.value)}
                                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600" />
                        </div>
                    </div> */}

                    <div className="space-y-4">

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Instrument Identification Number</label>
                                <input
                                    type="text"
                                    value={editForm.instrumentNumber}
                                    onChange={(e) => setEdit("instrumentNumber", e.target.value)}
                                    placeholder="Enter instrument number"
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Instrument Range</label>
                                <input
                                    type="text"
                                    value={editForm.instrumentRange}
                                    onChange={(e) => setEdit("instrumentRange", e.target.value)}
                                    placeholder="Enter instrument range"
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Make</label>
                                <input
                                    type="text"
                                    value={editForm.make}
                                    onChange={(e) => setEdit("make", e.target.value)}
                                    placeholder="Enter make"
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">SL.NO For Instrument</label>
                                <input
                                    type="text"
                                    value={editForm.slNoInstrument}
                                    onChange={(e) => setEdit("slNoInstrument", e.target.value)}
                                    placeholder="Enter serial number"
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Least Count</label>
                                <input
                                    type="text"
                                    value={editForm.leastCount}
                                    onChange={(e) => setEdit("leastCount", e.target.value)}
                                    placeholder="Enter least count"
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Frequency</label>
                                <input
                                    type="text"
                                    value={editForm.frequency}
                                    onChange={(e) => setEdit("frequency", e.target.value)}
                                    placeholder="Enter frequency"
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Error Acceptance Criteria</label>
                            <input
                                type="text"
                                value={editForm.errorAcceptance}
                                onChange={(e) => setEdit("errorAcceptance", e.target.value)}
                                placeholder="Enter error acceptance criteria"
                                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Reference Standard</label>
                            <input
                                type="text"
                                value={editForm.refStandard}
                                onChange={(e) => setEdit("refStandard", e.target.value)}
                                placeholder="Enter reference standard"
                                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Calibrated Date</label>
                                <input
                                    type="date"
                                    value={editForm.calibratedDate}
                                    onChange={(e) => setEdit("calibratedDate", e.target.value)}
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Calibrated Due Date</label>
                                <input
                                    type="date"
                                    value={editForm.calibratedDueDate}
                                    onChange={(e) => setEdit("calibratedDueDate", e.target.value)}
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Spec */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Specification / Description</label>
                        <textarea
                            rows={3} value={editForm.spec}
                            onChange={(e) => setEdit("spec", e.target.value)}
                            placeholder="Enter specification or description"
                            className="w-full border border-gray-300 px-4 py-2 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-purple-600" />
                    </div>

                    {/* Reason */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
                        <textarea
                            rows={3} value={editForm.reason}
                            onChange={(e) => setEdit("reason", e.target.value)}
                            placeholder="Reason for request"
                            className="w-full border border-gray-300 px-4 py-2 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-purple-600" />
                    </div>

                    {/* Status */}
                    {/* <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                        <select
                            value={editForm.status}
                            onChange={(e) => setEdit("status", e.target.value)}
                            className="w-full border border-gray-300 px-4 py-2 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-purple-600">
                            <option value="">Select status...</option>
                            {STATUS_OPTIONS.map((s) => (
                                <option key={s.value} value={s.value}>{s.label}</option>
                            ))}
                        </select>
                    </div> */}

                    {/* Document */}
                    {/* <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Document Attachment</label>
                        {editForm.existingDocument && !editForm.documentName && (
                            <p className="text-xs text-gray-500 mb-2 flex items-center gap-1">
                                <FileText size={12} />
                                Current: {editForm.existingDocument.split(/[\\/]/).pop()}
                            </p>
                        )}
                        <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 text-sm font-medium rounded-md hover:bg-gray-50">
                            <FileText size={14} />
                            {editForm.documentName ? "Change Document" : "Attach / Replace Document"}
                            <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg" className="hidden" onChange={handleEditDocumentChange} />
                        </label>
                        {editForm.documentName && (
                            <p className="text-xs text-gray-500 mt-2 flex items-center gap-1">
                                <FileText size={12} /> {editForm.documentName}
                            </p>
                        )}
                        <p className="text-xs text-gray-400 mt-1">PDF, DOC, XLS, PNG, JPG — max 10MB</p>
                    </div> */}

                    <SubmitButton isDisabled={isEditSubmitting} isLoading={isEditSubmitting} mode="edit" />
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
                                id="reStockQty"
                                name="reStockQty"
                                onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                    e.currentTarget.blur();
                                }}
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

            {/* Delete Confirm */}
            <DeleteConfirmationModal
                isOpen={isDeleteModalOpen} onClose={() => setDeleteModalOpen(false)}
                onConfirm={confirmDelete} isDeleting={isDeleting}
                title="Delete Instrument" message="Are you sure you want to delete this instrument?"
            />
        </div>
    );
};

export default InstrumentList;