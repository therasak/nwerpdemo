import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { FC, FormEvent } from "react";
import axios, { AxiosError } from "axios";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Trash2Icon, CirclePlusIcon, PencilIcon, Store, TriangleAlert } from "lucide-react";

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

/* =======================
   TYPES & INTERFACES
======================= */

interface Machine {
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

    machineNumber?: string;
    installationDate?: string;
    make?: string;
    modelNumber?: string;
    powerSource?: string;
    capacity?: string;
    leastCount?: string;
    criticalParts?: string;
    kw?: string;
    hp?: string;
}

interface MachineRequestFormState {
    type: "instruments" | "assets" | "tools" | "machines";
    name: string;
    qty: number | "";
    pendingQty?: number | "";
    description: string;
    reason: string;
    image?: File | null;
    imagePreview?: string;

    machineNumber?: string;
    installationDate?: string;
    make?: string;
    modelNumber?: string;
    powerSource?: string;
    capacity?: string;
    leastCount?: string;
    criticalParts?: string;
    kw?: string;
    hp?: string;
}

interface EditMachineFormState {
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

    machineNumber?: string;
    installationDate?: string;
    make?: string;
    modelNumber?: string;
    powerSource?: string;
    capacity?: string;
    leastCount?: string;
    criticalParts?: string;
    kw?: string;
    hp?: string;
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

const MACHINE_TYPES = ["instruments", "assets", "tools", "machines"] as const;

const toDateInput = (date?: string) => {
    if (!date) return "";
    return new Date(date).toISOString().split("T")[0];
};

/* =======================
   COMPONENT
======================= */

const Machines: FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector(
        (state: RootState) => state.systemSettings
    );

    const permissions = systemSettings?.permissions || [];

    const [searchParams, setSearchParams] = useSearchParams();

    const [machines, setMachines] = useState<Machine[]>([]);
    const [pagination, setPagination] = useState<PaginationData>({
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1,
    });

    const [isLoading, setIsLoading] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    const [isDeleteModalOpen, setDeleteModalOpen] = useState(false);
    const [itemToDelete, setItemToDelete] = useState<Machine | null>(null);

    // Request Machine modal state
    const [showRequestModal, setShowRequestModal] = useState(false);
    const [isRequestSubmitting, setIsRequestSubmitting] = useState(false);
    const [machineRequest, setMachineRequest] = useState<MachineRequestFormState>({
        type: "machines",
        name: "",
        qty: "",
        pendingQty: "",
        description: "",
        reason: "",
        image: null,
        imagePreview: undefined,

        machineNumber: "",
        installationDate: "",
        make: "",
        modelNumber: "",
        powerSource: "",
        capacity: "",
        leastCount: "",
        criticalParts: "",
        kw: "",
        hp: "",
    });

    const [reStockData, setReStockData] = useState({
        _id: "",
        qty: 0,
        reason: "",
        toolType: "machines",
    });

    // Edit Machine modal state
    const [showEditModal, setShowEditModal] = useState(false);
    const [isEditSubmitting, setIsEditSubmitting] = useState(false);
    const [itemToEdit, setItemToEdit] = useState<Machine | null>(null);
    const [restockPopup, setStockPopup] = useState(false);
    const [reStockSelectedItem, setRestockSelectedItem] = useState<Machine | null>(null);

    const [editForm, setEditForm] = useState<EditMachineFormState>({
        name: "",
        toolType: "machines",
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

        machineNumber: "",
        installationDate: "",
        make: "",
        modelNumber: "",
        powerSource: "",
        capacity: "",
        leastCount: "",
        criticalParts: "",
        kw: "",
        hp: "",
    });

    const search = searchParams.get("search") || "";
    const limit = Number(searchParams.get("limit") || 10);
    const page = Number(searchParams.get("page") || 1);

    /* =======================
       FETCH MACHINES
    ======================= */

    const fetchMachines = async () => {
        try {
            setIsLoading(true);
            const res = await axios.get(Constants.GET_ALL_MACHINES, {
                params: { search, limit, page },
                headers: { Authorization: `Bearer ${token}` },
            });

            setMachines(res.data.data.machines || []);
            setPagination(res.data.data.pagination);
        } catch {
            toast.error("Failed to fetch machines");
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchMachines();
    }, [search, limit, page]);

    /* =======================
       HANDLERS
    ======================= */

    const handleSearch = (value: string) => {
        setSearchParams({ search: value, limit: String(limit), page: "1" });
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({ search, limit: String(limit), page: String(newPage) });
    };

    const handleLimitChange = (newLimit: number) => {
        setSearchParams({ search, limit: String(newLimit), page: "1" });
    };

    const handleDeleteClick = (item: Machine) => {
        setItemToDelete(item);
        setDeleteModalOpen(true);
    };

    const openRequestModal = () => {
        setMachineRequest({
            type: "machines",
            name: "",
            qty: "",
            description: "",
            reason: "",
            image: null,
            imagePreview: undefined,

            machineNumber: "",
            installationDate: "",
            make: "",
            modelNumber: "",
            powerSource: "",
            capacity: "",
            leastCount: "",
            criticalParts: "",
            kw: "",
            hp: "",
        });
        setShowRequestModal(true);
    };

    const handleEditClick = (item: Machine) => {
        setItemToEdit(item);
        setEditForm({
            name: item.name || "",
            toolType: item.toolType || "machines",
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

            machineNumber: item.machineNumber || "",
            installationDate: toDateInput(item.installationDate),
            make: item.make || "",
            modelNumber: item.modelNumber || "",
            powerSource: item.powerSource || "",
            capacity: item.capacity || "",
            leastCount: item.leastCount || "",
            criticalParts: item.criticalParts || "",
            kw: item.kw || "",
            hp: item.hp || "",
        });
        setShowEditModal(true);
    };

    const handleEditChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;
        setEditForm((prev) => ({
            ...prev,
            [name]:
                name === "qty" || name === "maxQty" || name === "minQty"
                    ? value === "" ? "" : Number(value)
                    : value,
        }));
    };

    /* =======================
       SUBMIT MACHINE REQUEST
    ======================= */

    const handleRequestSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        try {
            setIsRequestSubmitting(true);
            await axios.post(Constants.MAKE_REQUEST_MACHINES, machineRequest, {
                headers: { Authorization: `Bearer ${token}` },
            });

            toast.success("Machine request submitted successfully");
            setShowRequestModal(false);
            fetchMachines();
        } catch (error) {
            const err = error as AxiosError<{ errors?: FormErrors; message?: string }>;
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
                `${Constants.UPDATE_REQUEST_MACHINES}/${itemToEdit._id}`,
                editForm,
                { headers: { Authorization: `Bearer ${token}` } }
            );

            toast.success("Machine updated successfully");
            setShowEditModal(false);
            fetchMachines();
        } catch (error) {
            const err = error as AxiosError<{ errors?: FormErrors; message?: string }>;
            if (err.response?.data?.errors) {
                const firstError = Object.values(err.response.data.errors)[0];
                toast.error(firstError || "Failed to update machine");
            } else {
                toast.error(err.response?.data?.message || "Failed to update machine");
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
                `${Constants.DELETE_MACHINES}/${itemToDelete._id}`,
                { headers: { Authorization: `Bearer ${token}` } }
            );

            toast.success("Machine deleted");
            fetchMachines();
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
    const handleRestockClick = (item: Machine) => {
        setRestockSelectedItem(item);
        setStockPopup(true);
    }


    const tableHeader = [
        "#", 
        "Machine Number", 
        "Machine Name", 
        "Installation Date", 
        "Make", 
        "Model Number", 
        "Type", 
        "Qty", 
        "Status", 
        "Actions"
    ];

    const tableActions = [
        {
            label: "Edit",
            slug: "edit",
            icon: <PencilIcon size={14} />,
            onClick: (item: Machine) => handleEditClick(item),
        },
        {
            label: "Restock",
            slug: "edit",
            icon: <Store size={14} />,
            onClick: (item: Machine) => handleRestockClick(item),
        },
        {
            label: "Delete",
            slug: "delete",
            icon: <Trash2Icon size={14} />,
            onClick: (item: Machine) => handleDeleteClick(item),
        },
    ];

    const allowedActions = tableActions.filter((action) =>
        hasPermission(
            permissions,
            "machines",
            action.slug.toLowerCase() as PermissionAction
        )
    );

    /* =======================
       PAGINATION RANGE
    ======================= */

    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    const handleChangeRestockData = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setReStockData((prev) => ({
            ...prev,
            _id: reStockSelectedItem?._id || "",
            [name]: name === "qty" ? (value === "" ? 0 : Number(value)) : value
        }))
    };


    const handleSubitRestock = async () => {
        if (!reStockSelectedItem) return;
        try {
            await axios.post(Constants.RESTOCK_TOOL_MACHINE, reStockData, { headers: { Authorization: `Bearer ${token}` } });

            toast.success("Machines restocked successfully");
            setStockPopup(false);
            fetchMachines();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Failed to restock machine");
        }
    };
    /* =======================
       JSX
    ======================= */

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold">Machines</h1>

                {hasPermission(permissions, "machines", "create") && (
                    <button
                        onClick={openRequestModal}
                        className="bg-green-600 text-white px-3 py-2 rounded-md flex items-center gap-2"
                    >
                        <CirclePlusIcon size={14} />
                        Request Machine
                    </button>
                )}
            </div>

            <div className="flex justify-between gap-4">
                <input
                    type="text"
                    placeholder="Search machines..."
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
                    machines.map((item, index) => (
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
                                item.machineNumber || "",
                                item.name || "",
                                item.installationDate ? new Date(item.installationDate).toLocaleDateString("en-GB") : "",
                                item.make || "",
                                item.modelNumber || "",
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

                {!isLoading && machines.length === 0 && (
                    <tr>
                        <td colSpan={tableHeader.length} className="text-center py-4">
                            No machines found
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

            {/* REQUEST MACHINE MODAL */}
            <Modal
                isOpen={showRequestModal}
                onClose={() => setShowRequestModal(false)}
                title="Request Machine"
            >
                <form onSubmit={handleRequestSubmit} className="space-y-4">
                    {/* Type Dropdown */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Type <em className="text-red-500">*</em>
                        </label>
                        <select
                            value={machineRequest.type}
                            onChange={(e) =>
                                setMachineRequest({
                                    ...machineRequest,
                                    type: e.target.value as MachineRequestFormState["type"],
                                })
                            }
                            className="w-full border border-gray-300 px-4 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                            disabled
                        >
                            {MACHINE_TYPES.map((t) => (
                                <option key={t} value={t}>
                                    {t.charAt(0).toUpperCase() + t.slice(1)}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Name */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Name of the Machine <em className="text-red-500">*</em>
                        </label>
                        <input
                            type="text"
                            placeholder="Enter machine name"
                            value={machineRequest.name}
                            onChange={(e) =>
                                setMachineRequest({ ...machineRequest, name: e.target.value })
                            }
                            className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>

                    {/* Quantity */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Pending Quantity <em className="text-red-500">*</em>
                        </label>
                        <input
                            type="number"
                            placeholder="Enter quantity"
                            min={1}
                            value={machineRequest.pendingQty}
                            onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                e.currentTarget.blur();
                            }}
                            onChange={(e) =>
                                setMachineRequest({
                                    ...machineRequest,
                                    pendingQty: e.target.value === "" ? "" : Number(e.target.value),
                                })
                            }
                            className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>

                    {machineRequest.type === "machines" && (
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Machine Number
                                </label>
                                <input
                                    type="text"
                                    name="machineNumber"
                                    placeholder="Enter machine number"
                                    value={machineRequest.machineNumber}
                                    onChange={(e) =>
                                        setMachineRequest({ ...machineRequest, machineNumber: e.target.value })
                                    }
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Installation Date
                                </label>
                                <input
                                    type="date"
                                    name="installationDate"
                                    value={machineRequest.installationDate}
                                    onChange={(e) =>
                                        setMachineRequest({ ...machineRequest, installationDate: e.target.value })
                                    }
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Make
                                </label>
                                <input
                                    type="text"
                                    name="make"
                                    placeholder="Enter make/brand"
                                    value={machineRequest.make}
                                    onChange={(e) =>
                                        setMachineRequest({ ...machineRequest, make: e.target.value })
                                    }
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Model Number
                                </label>
                                <input
                                    type="text"
                                    name="modelNumber"
                                    placeholder="Enter model number"
                                    value={machineRequest.modelNumber}
                                    onChange={(e) =>
                                        setMachineRequest({ ...machineRequest, modelNumber: e.target.value })
                                    }
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Power Source
                                </label>
                                <input
                                    type="text"
                                    name="powerSource"
                                    placeholder="e.g., Electric, Diesel, etc."
                                    value={machineRequest.powerSource}
                                    onChange={(e) =>
                                        setMachineRequest({ ...machineRequest, powerSource: e.target.value })
                                    }
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Capacity
                                </label>
                                <input
                                    type="text"
                                    name="capacity"
                                    placeholder="e.g., 500kg, 1000L, etc."
                                    value={machineRequest.capacity}
                                    onChange={(e) =>
                                        setMachineRequest({ ...machineRequest, capacity: e.target.value })
                                    }
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Least Count
                                </label>
                                <input
                                    type="text"
                                    name="leastCount"
                                    placeholder="Enter least count"
                                    value={machineRequest.leastCount}
                                    onChange={(e) =>
                                        setMachineRequest({ ...machineRequest, leastCount: e.target.value })
                                    }
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Critical Parts
                                </label>
                                <input
                                    type="text"
                                    name="criticalParts"
                                    placeholder="Enter critical parts"
                                    value={machineRequest.criticalParts}
                                    onChange={(e) =>
                                        setMachineRequest({ ...machineRequest, criticalParts: e.target.value })
                                    }
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Power (kW)
                                </label>
                                <input
                                    type="text"
                                    name="kw"
                                    placeholder="Enter power in kW"
                                    value={machineRequest.kw}
                                    onChange={(e) =>
                                        setMachineRequest({ ...machineRequest, kw: e.target.value })
                                    }
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Power (HP)
                                </label>
                                <input
                                    type="text"
                                    name="hp"
                                    placeholder="Enter power in HP"
                                    value={machineRequest.hp}
                                    onChange={(e) =>
                                        setMachineRequest({ ...machineRequest, hp: e.target.value })
                                    }
                                    className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                                />
                            </div>
                        </div>
                    )}

                    {/* Description */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Description / Specification
                        </label>
                        <textarea
                            placeholder="Enter description or specification"
                            value={machineRequest.description}
                            rows={3}
                            onChange={(e) =>
                                setMachineRequest({ ...machineRequest, description: e.target.value })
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
                            placeholder="Why do you need this machine?"
                            value={machineRequest.reason}
                            rows={3}
                            onChange={(e) =>
                                setMachineRequest({ ...machineRequest, reason: e.target.value })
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

            {/* EDIT MACHINE MODAL */}
            <Modal
                isOpen={showEditModal}
                onClose={() => setShowEditModal(false)}
                title="Edit Machine"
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
                            placeholder="Enter machine name"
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
                            {MACHINE_TYPES.map((t) => (
                                <option key={t} value={t}>
                                    {t.charAt(0).toUpperCase() + t.slice(1)}
                                </option>
                            ))}
                        </select>
                    </div> */}

                    {/* Qty / Min / Max */}
                    {/* <div className="grid grid-cols-3 gap-3"> */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Pending Quantity <em className="text-red-500">*</em>
                        </label>
                        <input
                            type="number"
                            readOnly={editForm.status === "completed"}
                            name="pendingQty"
                            onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                e.currentTarget.blur();
                            }}
                            placeholder="PendpendingQty"
                            min={0}
                            value={editForm.pendingQty}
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
                                name="minQty"
                                readOnly
                                placeholder="Min"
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
                                placeholder="Max"
                                min={0}
                                value={editForm.maxQty}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-3 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div> */}
                    {/* </div> */}

                    {/* Purchase Date / Warranty Date */}
                    {/* <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Purchase Date
                            </label>
                            <input
                                type="date"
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
                                name="warrantyDate"
                                value={editForm.warrantyDate}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-3 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>
                    </div> */}

                    {/* Placed */}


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

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Machine Number
                            </label>
                            <input
                                type="text"
                                name="machineNumber"
                                placeholder="Enter machine number"
                                value={editForm.machineNumber}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Installation Date
                            </label>
                            <input
                                type="date"
                                name="installationDate"
                                value={editForm.installationDate}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Make
                            </label>
                            <input
                                type="text"
                                name="make"
                                placeholder="Enter make/brand"
                                value={editForm.make}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Model Number
                            </label>
                            <input
                                type="text"
                                name="modelNumber"
                                placeholder="Enter model number"
                                value={editForm.modelNumber}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Power Source
                            </label>
                            <input
                                type="text"
                                name="powerSource"
                                placeholder="e.g., Electric, Diesel, etc."
                                value={editForm.powerSource}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Capacity
                            </label>
                            <input
                                type="text"
                                name="capacity"
                                placeholder="e.g., 500kg, 1000L, etc."
                                value={editForm.capacity}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Least Count
                            </label>
                            <input
                                type="text"
                                name="leastCount"
                                placeholder="Enter least count"
                                value={editForm.leastCount}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Critical Parts
                            </label>
                            <input
                                type="text"
                                name="criticalParts"
                                placeholder="Enter critical parts"
                                value={editForm.criticalParts}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Power (kW)
                            </label>
                            <input
                                type="text"
                                name="kw"
                                placeholder="Enter power in kW"
                                value={editForm.kw}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Power (HP)
                            </label>
                            <input
                                type="text"
                                name="hp"
                                placeholder="Enter power in HP"
                                value={editForm.hp}
                                onChange={handleEditChange}
                                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>
                    </div>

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
                            placeholder="Reason for this machine"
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
                                id="reStockQty"
                                onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                    e.currentTarget.blur();
                                }}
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
                title="Delete Machine"
                message="Are you sure you want to delete this machine?"
            />
        </div>
    );
};

export default Machines;