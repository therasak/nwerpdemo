import {useState, useEffect} from "react";
import {useLocation, useNavigate} from "react-router-dom";
import type {FC, ChangeEvent, FormEvent} from "react";
import axios, {AxiosError} from "axios";
import {useSelector} from "react-redux";
import {toast} from "react-toastify";
import {Upload, ArrowLeft, FileText} from "lucide-react";

import Constants from "../../../constants/api";
import SubmitButton from "@components/admin/SubmitButton";

import type {RootState} from "../../../store";
import type {PendingRequest, RequestSource} from "./AcceptToolsRequests";

/* =======================
   TYPES
======================= */

interface AcceptFormState {
    name: string;
    toolType: string;       // readonly — prefilled from source
    qty: number | "";
    pendingQty?: number | ""; // for tools, to track requested qty separate from actual qty
    minQty: number;
    maxQty: number;
    spec: string;
    reason: string;
    placed: string;
    purchaseDate: string;
    warrantyDate: string;
    image: File | null;
    imagePreview: string;
    documentAttach: File | null;
    documentName: string;
}

type FormErrors = {[key: string]: string};

/* =======================
   SOURCE CONFIG
======================= */

const SOURCE_LABEL: Record<RequestSource, string> = {
    tools: "Tool",
    assets: "Asset",
    machines: "Machine",
    instrument: "Instruments",
};

// toolType value = source itself (tools, assets, machines, instruments)
const SOURCE_TYPE_LABEL: Record<RequestSource, string> = {
    tools: "Tools",
    assets: "Assets",
    machines: "Machines",
    instrument: "Instruments",
};

// const SOURCE_COLOR: Record<RequestSource, string> = {
//     tools: "text-blue-600 bg-blue-50 border-blue-200",
//     assets: "text-amber-600 bg-amber-50 border-amber-200",
//     machines: "text-purple-600 bg-purple-50 border-purple-200",
//     instruments: "text-green-600 bg-green-50 border-green-200",
// };

/* =======================
   COMPONENT
======================= */

const AcceptToolForm: FC = () => {
    const navigate = useNavigate();
    const location = useLocation();

    const {token} = useSelector((state: RootState) => state.auth);

    const request = location.state?.request as PendingRequest | undefined;

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formErrors, setFormErrors] = useState<FormErrors>({});

    const [form, setForm] = useState<AcceptFormState>({
        name: "",
        toolType: "",
        qty: "",
        pendingQty: "",
        minQty: 0,
        maxQty: 0,
        spec: "",
        reason: "",
        placed: "",
        purchaseDate: "",
        warrantyDate: "",
        image: null,
        imagePreview: "",
        documentAttach: null,
        documentName: "",
    });

    // Pre-fill on mount
    useEffect(() => {
        if (!request) {
            toast.error("No request data found");
            navigate(-1);
            return;
        }
        setForm((prev) => ({
            ...prev,
            name: request.name || "",
            toolType: request.source,        // prefilled + readonly = source value
            qty: request.qty ?? "",
            pendingQty: request.pendingQty ?? "",
            spec: request.spec || "",
            reason: request.reason || "",
            imagePreview: request.image || "",
        }));
    }, []);

    if (!request) return null;

    const source = request.source;

    /* =======================
       HANDLERS
    ======================= */

    const set = (key: keyof AcceptFormState, value: string | number) => {
        setForm((prev) => ({...prev, [key]: value}));
        setFormErrors((prev) => {
            const copy = {...prev};
            delete copy[key];
            return copy;
        });
    };

    const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {toast.error("Image must be under 5MB"); return;}
        setForm((prev) => ({...prev, image: file, imagePreview: URL.createObjectURL(file)}));
    };

    const handleDocumentChange = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 10 * 1024 * 1024) {toast.error("Document must be under 10MB"); return;}
        setForm((prev) => ({...prev, documentAttach: file, documentName: file.name}));
    };

    /* =======================
       VALIDATION
    ======================= */

    const validate = (): boolean => {
        const errors: FormErrors = {};
        if (!form.name.trim()) errors.name = "Name is required";
        // if (!form.qty || Number(form.qty) <= 0) errors.qty = "Valid quantity is required";
        if (!form.placed.trim()) errors.placed = "Location is required";
        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    /* =======================
       SUBMIT
    ======================= */

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!validate()) return;

        const formData = new FormData();
        formData.append("name", form.name.trim());
        formData.append("toolType", form.toolType);   // source value
        formData.append("qty", String(form.qty));
        formData.append("pendingQty", String(form.pendingQty));
        formData.append("minQty", String(form.minQty));
        formData.append("maxQty", String(form.maxQty));
        formData.append("spec", form.spec.trim());
        formData.append("reason", form.reason.trim());
        formData.append("placed", form.placed.trim());
        formData.append("purchaseDate", form.purchaseDate);
        formData.append("warrantyDate", form.warrantyDate);
        formData.append("source", source);
        formData.append("status", "completed");

        if (form.image) formData.append("image", form.image);
        if (form.documentAttach) formData.append("documentAttach", form.documentAttach);

        try {
            setIsSubmitting(true);
            await axios.put(
                `${Constants.ACCEPT_PENDING_REQUEST}/${request._id}`,
                formData,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "multipart/form-data",
                    },
                }
            );
            toast.success(`${SOURCE_LABEL[source]} accepted and saved successfully`);
            navigate(-1);
        } catch (error) {
            const err = error as AxiosError<{errors?: FormErrors; message?: string}>;
            if (err.response?.data?.errors) {
                setFormErrors(err.response.data.errors);
            } else {
                toast.error(err.response?.data?.message || "Failed to save");
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    /* =======================
       JSX
    ======================= */

    return (
        <div className="max-w-3xl mx-auto space-y-6">

            {/* Page Header */}
            <div className="flex items-center gap-4">
                <button
                    type="button"
                    onClick={() => navigate(-1)}
                    className="p-2 rounded-md hover:bg-gray-100 text-gray-600"
                >
                    <ArrowLeft size={20} />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">Accept Request</h1>
                    <p className="text-sm text-gray-500 mt-0.5">
                        Review and fill in the details to approve this request
                    </p>
                </div>
                {/* <span className={`ml-auto px-3 py-1 rounded-full text-xs font-semibold capitalize border ${SOURCE_COLOR[source]}`}>
                    {SOURCE_LABEL[source]}
                </span> */}
            </div>

            <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 shadow-sm divide-y divide-gray-100">

                {/* ── Basic Info ── */}
                <div className="px-6 py-5 space-y-4">
                    <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Basic Information</h2>

                    {/* Image */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Image</label>
                        <div className="flex items-center gap-4">
                            <div className="w-20 h-20 border-2 border-dashed border-gray-300 rounded-lg flex items-center justify-center bg-gray-50 overflow-hidden">
                                {form.imagePreview ? (
                                    <img src={form.imagePreview} alt="preview" className="w-full h-full object-cover" />
                                ) : (
                                    <Upload className="text-purple-400 w-6 h-6" />
                                )}
                            </div>
                            <div>
                                <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 bg-purple-600 text-white text-sm font-medium rounded-md hover:bg-purple-700">
                                    <Upload size={14} />
                                    Upload Image
                                    <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={handleImageChange} />
                                </label>
                                <p className="text-xs text-gray-400 mt-1">JPG, PNG — max 5MB</p>
                            </div>
                        </div>
                    </div>

                    {/* Name */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Name <em className="text-red-500">*</em>
                        </label>
                        <input
                            type="text"
                            value={form.name}
                            onChange={(e) => set("name", e.target.value)}
                            placeholder={`Enter ${SOURCE_LABEL[source]?.toLowerCase()} name`}
                            className={`w-full border px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600 ${formErrors.name ? "border-red-400" : "border-gray-300"
                                }`}
                        />
                        {formErrors.name && <p className="text-red-500 text-xs mt-1">{formErrors.name}</p>}
                    </div>

                    {/* Tool Type — readonly, prefilled from source */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Type
                        </label>
                        <div className="w-full border border-gray-200 bg-gray-50 px-4 py-2 rounded-md flex items-center justify-between">
                            <span className="text-sm text-gray-700 capitalize font-medium">
                                {SOURCE_TYPE_LABEL[source]}
                            </span>
                            {/* <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${SOURCE_COLOR[source]}`}>
                                Read only
                            </span> */}
                        </div>
                    </div>

                    {/* Qty */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Quantity <em className="text-red-500">*</em>
                        </label>
                        <input
                            type="number"
                            min={1}
                            onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                e.currentTarget.blur();
                            }}
                            value={form.pendingQty}
                            onChange={(e) => set("pendingQty", e.target.value === "" ? "" : Number(e.target.value))}
                            placeholder="Enter quantity"
                            className={`w-full border px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600 ${formErrors.qty ? "border-red-400" : "border-gray-300"
                                }`}
                        />
                        {formErrors.qty && <p className="text-red-500 text-xs mt-1">{formErrors.qty}</p>}
                    </div>

                    {/* Placed */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Placed <em className="text-red-500">*</em>
                        </label>
                        <input
                            type="text"
                            value={form.placed}
                            onChange={(e) => set("placed", e.target.value)}
                            placeholder="e.g. Warehouse A, Room 3"
                            className={`w-full border px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600 ${formErrors.placed ? "border-red-400" : "border-gray-300"
                                }`}
                        />
                        {formErrors.placed && <p className="text-red-500 text-xs mt-1">{formErrors.placed}</p>}
                    </div>
                </div>

                {/* ── Dates ── */}
                <div className="px-6 py-5 space-y-4">
                    <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Dates</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Purchase Date</label>
                            <input
                                type="date"
                                value={form.purchaseDate}
                                onChange={(e) => set("purchaseDate", e.target.value)}
                                className="w-full border uppercase border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Warranty Date</label>
                            <input
                                type="date"
                                value={form.warrantyDate}
                                onChange={(e) => set("warrantyDate", e.target.value)}
                                className="w-full border uppercase border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>
                    </div>
                </div>

                {/* ── Min / Max Qty ── */}
                <div className="px-6 py-5 space-y-4">
                    <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Min and Max Quantities</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Minimum Quantity</label>
                            <input
                                type="number"
                                onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                    e.currentTarget.blur();
                                }}
                                value={form.minQty}
                                onChange={(e) => set("minQty", parseInt(e.target.value))}
                                className="w-full border uppercase border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Maximum Quantity</label>
                            <input
                                type="number"
                                onWheel={(e: React.WheelEvent<HTMLInputElement>) => {
                                    e.currentTarget.blur();
                                }}
                                value={form.maxQty}
                                onChange={(e) => set("maxQty", parseInt(e.target.value))}
                                className="w-full border uppercase border-gray-300 px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
                            />
                        </div>
                    </div>
                </div>

                {/* ── Details ── */}
                <div className="px-6 py-5 space-y-4">
                    <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Details</h2>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Specification / Description</label>
                        <textarea
                            rows={3}
                            value={form.spec}
                            onChange={(e) => set("spec", e.target.value)}
                            placeholder="Enter specification or description"
                            className="w-full border border-gray-300 px-4 py-2 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
                        <textarea
                            rows={3}
                            value={form.reason}
                            onChange={(e) => set("reason", e.target.value)}
                            placeholder="Reason for request"
                            className="w-full border border-gray-300 px-4 py-2 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>
                </div>

                {/* ── Document ── */}
                <div className="px-6 py-5 space-y-4">
                    <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Document Attachment</h2>
                    <div>
                        <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 text-sm font-medium rounded-md hover:bg-gray-50">
                            <FileText size={14} />
                            {form.documentName ? "Change Document" : "Attach Document"}
                            <input
                                type="file"
                                accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg"
                                className="hidden"
                                onChange={handleDocumentChange}
                            />
                        </label>
                        {form.documentName && (
                            <p className="text-xs text-gray-500 mt-2 flex items-center gap-1">
                                <FileText size={12} />
                                {form.documentName}
                            </p>
                        )}
                        <p className="text-xs text-gray-400 mt-1">PDF, DOC, XLS, PNG, JPG — max 10MB</p>
                    </div>
                </div>

                {/* ── Footer ── */}
                <div className="px-6 py-5 flex items-center justify-end gap-3">
                    <button
                        type="button"
                        onClick={() => navigate(-1)}
                        className="px-5 py-2 text-sm text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50"
                    >
                        Cancel
                    </button>
                    <SubmitButton
                        isDisabled={isSubmitting}
                        isLoading={isSubmitting}
                        mode="create"
                    />
                </div>
            </form>
        </div>
    );
};

export default AcceptToolForm;